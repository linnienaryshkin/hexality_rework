import React from "react";
import ReactDOM from "react-dom/client";
import { Router } from "./Router";

const root = document.getElementById("app");
if (!root) throw new Error("Root element not found");

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <Router />
  </React.StrictMode>
);
