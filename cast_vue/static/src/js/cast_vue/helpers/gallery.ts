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
  return {
    src: image.dataset.fullsrc || image.dataset.modalSrc || image.src,
    srcset: image.dataset.modalSrcset ?? "",
    avif: source?.dataset.modalSrcset ?? "",
    sizes: image.dataset.modalSizes ?? "",
    alt,
    caption: image.closest("figure")?.querySelector("figcaption")?.textContent?.trim() || alt,
    width: image.dataset.modalWidth ?? "",
    height: image.dataset.modalHeight ?? "",
  };
}

// Thumbnails are links to the large image. A plain click opens the viewer
// instead, with the images of the same gallery as neighbours.
export function installGalleries(open: (images: ViewerImage[], index: number) => void): void {
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element | null)?.closest?.("a[data-cv-image]");
    const image = link?.querySelector("img");
    if (!link || !image) return;
    const gallery = link.closest(".cast-gallery-container") ?? link;
    const images = Array.from(gallery.querySelectorAll<HTMLImageElement>(IMAGE));
    event.preventDefault();
    open(images.map(viewerImage), Math.max(0, images.indexOf(image)));
  });
}
