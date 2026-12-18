import { createRouter, createWebHashHistory } from "vue-router";

const routes = [
  {
    path: "/settings",
    name: "Settings",
    component: () => import("./pages/settings.vue")
  },
  {
    path: "/",
    name: "Index",
    component: () => import("./pages/index.vue")
  },
  {
    path: "/edit/:layoutId",
    name: "Edit",
    component: () => import("./pages/edit.vue")
  },
  {
    path: "/studio/:layoutId",
    name: "Studio",
    component: () => import("./pages/edit.vue")
  },
  {
    path: "/image",
    name: "Image",
    component: () => import("./pages/image.vue")
  },
  {
    path: "/visualizer/",
    name: "VisualizerHome",
    component: () => import("./pages/visualizer/index.vue")
  },
  {
    path: "/visualizer/:layoutId",
    name: "VisualizerId",
    component: () => import("./pages/visualizer/layout.vue")
  }
];

const router = createRouter({
  history: createWebHashHistory(),
  routes
});

export default router;
