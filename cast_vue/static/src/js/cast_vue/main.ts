import '../../css/cast_vue/fonts.css';
import '../../css/cast_vue/styles.css';
import '../../css/cast_vue/pygments.css';
import 'vite/modulepreload-polyfill';  // recommended by django-vite, dunno why

import { createApp } from 'vue';
import AppearanceMenu from './components/AppearanceMenu.vue';
import AudioPlayer from './components/AudioPlayer.vue';
import CommentThread from './components/CommentThread.vue';
import PageOverlays from './components/PageOverlays.vue';
import PlayButton from './components/PlayButton.vue';
import Styleguide from './components/Styleguide.vue';
import { initColorScheme } from './helpers/colorScheme';
import { initFacetFinders } from './helpers/facetFinder';
import { initFeedCopy } from './helpers/feedCopy';
import { mountIslands, unmountIslands } from './helpers/islands';
import { installPageSwap } from './helpers/pageSwap';

// Django renders the pages. These components take over the elements that need
// behaviour; everything else works without them.
const islands = {
  appearance: AppearanceMenu,
  comments: CommentThread,
  play: PlayButton,
  player: AudioPlayer,
};

function enter(root: ParentNode): void {
  mountIslands(islands, root);
  initFeedCopy(root);
  initFacetFinders(root);
}

initColorScheme();
enter(document);
const overlays = document.getElementById('cv-overlays');
if (overlays) createApp(PageOverlays).mount(overlays);
// django-cast's styleguide page brings its own mount point.
const styleguide = document.getElementById('cast-vue-styleguide-data') && document.getElementById('app');
if (styleguide) createApp(Styleguide).mount(styleguide);
installPageSwap({ leave: unmountIslands, enter });
