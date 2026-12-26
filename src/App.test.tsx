import React from "react";
import { render } from "@testing-library/react";
import App from "./App";

test("renders Ryzen Controller", () => {
  const { getByAltText } = render(<App />);
  expect(getByAltText("Ryzen Controller")).toBeInTheDocument();
});
