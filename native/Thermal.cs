// Windows x64, .NET Framework 4. No general command, register, DLL or module
// path is accepted from callers. Only the verified 7535HS configuration is supported.
using System;
using System.IO;
using System.Threading;
using System.Diagnostics;
using System.Security.Principal;
using System.Security.Cryptography;
using System.Runtime.InteropServices;
using Microsoft.Win32;

internal static class Thermal
{
    const string Library = @"C:\Program Files\PawnIO\PawnIOLib.dll";
    const string LibraryHash = "D71F62627D66983BB9F5B1C269F27BCD8C1B8A46E794377A6330F84C198F4443";
    const string ModuleHash = "301D9CA397108E09F31BFBD5AC4C9BB4F352A5DE68532C32DB3BA7DDCDE93450";
    const int Invalid = 2, Unsupported = 3, Missing = 4, Integrity = 5, Busy = 6,
        Access = 7, Sensor = 8, Declined = 9, Rejected = 10, Restored = 11,
        Unconfirmed = 12, Stale = 13, Unknown = 14;

    [DllImport(Library)] static extern int pawnio_open(out IntPtr handle);
    [DllImport(Library)] static extern int pawnio_close(IntPtr handle);
    [DllImport(Library)] static extern int pawnio_load(IntPtr handle, byte[] blob, ulong size);
    [DllImport(Library, ExactSpelling = true, CharSet = CharSet.Ansi)]
    static extern int pawnio_execute(IntPtr handle, string function, ulong[] input, ulong inputCount,
        [Out] ulong[] output, ulong outputCount, out ulong count);
    static IntPtr handle;

    static ulong[] Call(string function, int size, params ulong[] args)
    {
        ulong count;
        ulong[] output = new ulong[size];
        int hr = pawnio_execute(handle, function, args, (ulong)args.Length, output, (ulong)size, out count);
        if (hr < 0 || count != (ulong)size) throw new IOException(function);
        return output;
    }

    static byte[] Verified(string file, string expected)
    {
        byte[] bytes = File.ReadAllBytes(file);
        using (var hash = SHA256.Create())
            if (BitConverter.ToString(hash.ComputeHash(bytes)).Replace("-", "") != expected)
                throw new InvalidDataException();
        return bytes;
    }

    struct Reading
    {
        public int Limit;
        public float Current;

        // A single exit code carries the result across UAC without temporary files.
        public int Encode(int previous)
        {
            return 100000000 + previous * 100000 + Limit * 1000 + (int)Math.Round(Current * 5);
        }
    }

    static Reading Read()
    {
        // Rembrandt uses the zero-argument PM transfer, as in RyzenAdj v0.19.
        for (int attempt = 0; ; attempt++) {
            try {
                Call("ioctl_send_smu_command", 6, 0x65, 0, 0, 0, 0, 0, 0);
                break;
            } catch (IOException) {
                if (attempt >= 2) throw;
                Thread.Sleep(attempt == 0 ? 10 : 100);
            }
        }
        // PM table 0x450004/5, offsets 0x40 (limit) and 0x44 (current Tctl).
        var pair = BitConverter.GetBytes(Call("ioctl_read_pm_table", 9)[8]);
        float raw = BitConverter.ToSingle(pair, 0);
        int limit = (int)Math.Round(raw);
        float current = BitConverter.ToSingle(pair, 4);
        if (!(limit >= 60 && limit <= 95 && Math.Abs(raw - limit) < 0.05 && current > 0 && current <= 120))
            throw new InvalidDataException();
        return new Reading { Limit = limit, Current = current };
    }

    // Rembrandt MP1 mailbox. RyzenSMU's generic send command routes to PSMU,
    // a different mailbox, and must not be used for setting Tctl.
    const ulong Response = 0x3B10578, Argument = 0x3B10998, Message = 0x3B10528;
    static ulong Ready()
    {
        var clock = Stopwatch.StartNew();
        do {
            ulong status = Call("ioctl_read_smu_register", 1, Response)[0];
            if (status != 0) return status;
            Thread.Sleep(1);
        } while (clock.ElapsedMilliseconds < 250);
        throw new TimeoutException();
    }

    static void SetLimit(int celsius)
    {
        if (celsius < 60 || celsius > 95) throw new ArgumentOutOfRangeException();
        Ready();
        Call("ioctl_write_smu_register", 0, Response, 0);
        Call("ioctl_write_smu_register", 0, Argument, (ulong)celsius);
        for (ulong i = 1; i < 6; i++)
            Call("ioctl_write_smu_register", 0, Argument + i * 4, 0);
        Call("ioctl_write_smu_register", 0, Message, 0x19);
        if (Ready() != 1) throw new IOException("Tctl rejected");
    }

    static Reading Verify(int target)
    {
        Thread.Sleep(150);
        Reading first = Read();
        Thread.Sleep(350);
        Reading second = Read();
        if (first.Limit != target || second.Limit != target) throw new IOException("Tctl not confirmed");
        return second;
    }

    static int ProcessRequest(int target, int expected)
    {
        if (Call("ioctl_get_code_name", 1)[0] != 10) return Unsupported;
        ulong table = Call("ioctl_resolve_pm_table", 2)[0];
        if (table != 0x00450004 && table != 0x00450005) return Unsupported;
        Reading before = Read();
        int original = before.Limit;
        if (target == 0) return before.Encode(original);
        // A first click can lower the limit. Raising it requires a confirmed baseline.
        if (expected == 0 ? target > original : expected != original) return Stale;
        if (target == original) return before.Encode(original);
        try {
            SetLimit(target);
            return Verify(target).Encode(original);
        } catch {
            // Never replace a different limit selected concurrently by the OEM.
            try {
                int limit = Read().Limit;
                if (limit == original) return Rejected;
                if (limit != target) return Unconfirmed;
                SetLimit(original);
                Verify(original);
                return Restored;
            } catch { return Unconfirmed; }
        }
    }

    static bool Valid(string s, out int n)
    {
        return Int32.TryParse(s, out n) && n >= 60 && n <= 95 && n.ToString() == s;
    }

    static int Run(string[] args)
    {
        int target = 0, expected = 0;
        if (!(args.Length == 1 && args[0] == "read") &&
            !(args.Length == 3 && args[0] == "apply" && Valid(args[1], out target) && (args[2] == "0" || Valid(args[2], out expected))))
            return Invalid;
        var cpu = @"HKEY_LOCAL_MACHINE\HARDWARE\DESCRIPTION\System\CentralProcessor\0";
        if (!Convert.ToString(Registry.GetValue(cpu, "ProcessorNameString", "")).Contains("Ryzen 5 7535HS ") ||
            !Convert.ToString(Registry.GetValue(cpu, "Identifier", "")).StartsWith("AMD64 Family 25 Model 68 "))
            return Unsupported;
        if (!File.Exists(Library)) return Missing;
        // Hold the library open without write or delete sharing during verification and use.
        using (File.OpenRead(Library)) {
            Verified(Library, LibraryHash);
            var blob = Verified(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "RyzenSMU.bin"), ModuleHash);
            if (!new WindowsPrincipal(WindowsIdentity.GetCurrent()).IsInRole(WindowsBuiltInRole.Administrator)) {
                var info = new ProcessStartInfo(typeof(Thermal).Assembly.Location, String.Join(" ", args));
                info.UseShellExecute = true;
                info.Verb = "runas";
                info.WindowStyle = ProcessWindowStyle.Hidden;
                using (var child = Process.Start(info)) {
                    child.WaitForExit();
                    return child.ExitCode;
                }
            }
            if (pawnio_open(out handle) < 0) return Access;
            try {
                using (var pci = new Mutex(false, @"Global\Access_PCI")) {
                    try { if (!pci.WaitOne(2000)) return Busy; }
                    catch (AbandonedMutexException) { }
                    try {
                        if (pawnio_load(handle, blob, (ulong)blob.Length) < 0) return Access;
                        try { return ProcessRequest(target, expected); }
                        catch { return Sensor; }
                    } finally { pci.ReleaseMutex(); }
                }
            } finally { pawnio_close(handle); }
        }
    }

    public static int Main(string[] args)
    {
        try { return Run(args); }
        catch (System.ComponentModel.Win32Exception ex) { return ex.NativeErrorCode == 1223 ? Declined : Access; }
        catch (InvalidDataException) { return Integrity; }
        catch (UnauthorizedAccessException) { return Access; }
        catch (FileNotFoundException) { return Missing; }
        catch { return Unknown; }
    }
}
