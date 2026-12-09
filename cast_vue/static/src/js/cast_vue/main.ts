import '../../css/cast_vue/fonts.css';
import '../../css/cast_vue/styles.css';
import '../../css/cast_vue/pygments.css';
import '../../css/cast_vue/content.css';
import '../../css/cast_vue/player.css';
import '../../css/cast_vue/subscribe.css';
import 'vite/modulepreload-polyfill';  // recommended by django-vite, dunno why

import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { createRouter, createWebHistory } from "vue-router";
import config, { configError } from './config';
import LoadPostList from "./components/LoadPostList.vue";
import PostDetail from "./components/PostDetail.vue";
import Styleguide from "./components/Styleguide.vue";
import { installRouteTransitions, waitForRenderedContent } from "./helpers/viewTransitions";
import { initColorScheme } from "./helpers/colorScheme";
import { initFeedCopy } from "./helpers/feedCopy";

import AppearanceMenu from "./components/AppearanceMenu.vue";

import App from './App.vue';

initColorScheme();
initFeedCopy();

function start(mountPoint: HTMLElement) {
    const routes = config.pageType === "styleguide"
        ? [
            {
                path: "/",
                name: "Styleguide",
                component: Styleguide,
            },
        ]
        : [
            {
                path: "/",
                name: "PostList",
                component: LoadPostList,
            },
            {
                path: "/:slug/",
                name: "PostDetail",
                component: PostDetail,
            },
        ];

    const router = createRouter({
        history: createWebHistory(config.routerBase),
        routes,
        scrollBehavior(to, from, savedPosition) {
            if (savedPosition) {
                if (to.name === "Styleguide") return savedPosition;
                return waitForRenderedContent().then(() => (router.currentRoute.value === to ? savedPosition : false));
            }
            if (to.hash) return { el: to.hash, top: 72 };
            if (to.path !== from.path || to.query.page !== from.query.page) return { top: 0 };
            return false;
        },
    });
    installRouteTransitions(router);

    const app = createApp(App)
    app.use(router);

    const pinia = createPinia()
    app.use(pinia);

    app.mount(mountPoint)
}

// django-cast supplies the styleguide template with its own page-type marker.
const mountPoint = document.querySelector<HTMLElement>("[data-cv-spa]")
    ?? (config?.pageType === "styleguide" ? document.getElementById("app") : null);
if (mountPoint) {
    if (configError === null) {
        start(mountPoint);
    } else {
        console.error("cast-vue: invalid configuration", configError);
    }
}
document.querySelectorAll("[data-cv-color-scheme]").forEach((mount) => createApp(AppearanceMenu).mount(mount));
