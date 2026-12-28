export interface ViewerImage {
  src: string;
  srcset: string;
  avif: string;
  sizes: string;
  alt: string;
  caption: string;
  width: string;
  height: string;
}

const IMAGE = "a[data-cv-image] img";

function viewerImage(image: HTMLImageElement): ViewerImage {
  const source = image.closest("picture")?.querySelector("source");
  const alt = image.getAttribute("alt") ?? "";
  const link = image.closest("a");
  return {
    // The link is the large picture; sites with an older template may name it on the image.
    src: image.dataset.fullsrc || (link?.getAttribute("href") && link.href) || image.src,
    srcset: image.dataset.modalSrcset ?? "",
    avif: source?.dataset.modalSrcset ?? "",
    sizes: image.dataset.modalSizes ?? "",
    alt,
    caption: image.closest("figure")?.querySelector("figcaption")?.textContent?.trim() || alt,
    width: image.dataset.modalWidth ?? "",
    height: image.dataset.modalHeight ?? "",
  };
}

const IMAGE_FILE = /\.(avif|webp|jpe?g|png|gif)$/i;

// A single picture of a post, which links to its own file.
function singleImage(image: HTMLImageElement, link: HTMLAnchorElement): ViewerImage {
  const srcset = image.getAttribute("srcset") ?? "";
  const largest = srcset.split(",").pop()?.trim().split(/\s+/)[0];
  return {
    ...viewerImage(image),
    src: largest || link.href,
    srcset,
    avif: image.closest("picture")?.querySelector('source[type="image/avif"]')?.getAttribute("srcset") ?? "",
    sizes: "100vw",
    width: image.getAttribute("width") ?? "",
    height: image.getAttribute("height") ?? "",
  };
}

// Thumbnails are links to the large image. A plain click opens the viewer
// instead, with the images of the same gallery as neighbours. A single picture
// opens there too: its link would leave the page and end the playback.
export function installGalleries(open: (images: ViewerImage[], index: number) => void): void {
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element | null)?.closest?.<HTMLAnchorElement>("a[data-cv-image], .block-image a");
    const image = link?.querySelector("img");
    if (!link || !image) return;
    if (!link.hasAttribute("data-cv-image")) {
      if (!IMAGE_FILE.test(link.pathname)) return;
      event.preventDefault();
      open([singleImage(image, link)], 0);
      return;
    }
    const gallery = link.closest(".cast-gallery-container") ?? link;
    const images = Array.from(gallery.querySelectorAll<HTMLImageElement>(IMAGE));
    event.preventDefault();
    open(images.map(viewerImage), Math.max(0, images.indexOf(image)));
  });
}
