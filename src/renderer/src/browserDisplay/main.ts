/** Standalone page, deliberately independent of the editor and Electron preload. */
import { createApp } from "vue";
import "../assets/styles/reset.scss";
import BrowserDisplay from "./BrowserDisplay.vue";

createApp(BrowserDisplay).mount("#app");
