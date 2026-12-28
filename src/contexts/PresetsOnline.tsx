import { createContext } from "react";

let context: PresetsOnlineContextType = {
  error: false,
  loading: true,
  list: [],
  update() {},
  uploadPreset(preset) {
    return Promise.reject(new Error("Presets online context is not initialized."));
  },
  upvote() {
    return Promise.reject(new Error("Presets online context is not initialized."));
  },
  downvote() {
    return Promise.reject(new Error("Presets online context is not initialized."));
  },
};

const PresetsOnlineContext = createContext(context);
PresetsOnlineContext.displayName = "PresetsOnlineContext";

export default PresetsOnlineContext;
