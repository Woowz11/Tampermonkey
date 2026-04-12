console.log("MRBEASTIFY LOADED", location.href);

const IMAGES_PATH = "images/";
const EXTENSION_NAME = chrome.runtime.getManifest().name;

// Config
let extensionIsDisabled = false;
let appearChance = 1.00;
let flipChance = 0.25;

// ЕДИНСТВЕННАЯ КОНСТАНТНАЯ КАРТИНКА
const OVERLAY_IMAGE_URL =
    "https://woowz11.github.io/woowzsite/source/specialforrandomsite/10056771.889999975_image.png";

// Apply the overlay
function applyOverlay(thumbnailElement, flip = false) {
    console.log("apply ))))) lolg bro " + thumbnailElement);

    const overlayImage = document.createElement("img");
    overlayImage.id = EXTENSION_NAME;

    overlayImage.src = OVERLAY_IMAGE_URL;

    overlayImage.style.position = "absolute";
    overlayImage.style.top = overlayImage.style.left = "50%";
    overlayImage.style.width = "100%";
    overlayImage.style.transform =
        `translate(-50%, -50%) ${flip ? "scaleX(-1)" : ""}`;

    overlayImage.style.zIndex = "0";

    thumbnailElement.parentElement.insertBefore(
        overlayImage,
        thumbnailElement.nextSibling
    );
}

// Find thumbnails
function FindThumbnails() {
    const imageSelectors = [
        "ytd-thumbnail a > yt-image > img.yt-core-image",
        'img.style-scope.yt-img-shadow[width="86"]',
        '.yt-thumbnail-view-model__image img',
        'img.ytCoreImageHost'
    ];

    const allImages = [];
    for (const selector of imageSelectors) {
        allImages.push(...Array.from(document.querySelectorAll(selector)));
    }

    const targetAspectRatio = [16 / 9, 4 / 3];
    const errorMargin = 0.02;

    let listAllThumbnails = allImages.filter(image => {
        if (image.height === 0) return false;

        const aspectRatio = image.width / image.height;

        return (
            Math.abs(aspectRatio - targetAspectRatio[0]) < errorMargin ||
            Math.abs(aspectRatio - targetAspectRatio[1]) < errorMargin
        );
    });

    const videoWallImages =
        document.querySelectorAll(".ytp-videowall-still-image");

    const cuedThumbnailOverlays =
        document.querySelectorAll('div.ytp-cued-thumbnail-overlay-image');

    listAllThumbnails.push(...videoWallImages, ...cuedThumbnailOverlays);

    return listAllThumbnails.filter(image => {
        const parent = image.parentElement;

        const isVideoPreview =
            parent.closest("#video-preview") !== null ||
            Array.from(parent.classList).some(cls => cls.includes("ytAnimated"));

        const isChapter =
            parent.closest("#endpoint") !== null;

        const processed = Array.from(parent.children).filter(child => {
            const alreadyHasOverlay =
                child.id &&
                child.id.includes(EXTENSION_NAME);

            return (
                alreadyHasOverlay ||
                isVideoPreview ||
                isChapter
            );
        });

        return processed.length === 0;
    });
}

// Apply overlays
function applyOverlayToThumbnails() {
    const thumbnailElements = FindThumbnails();

    thumbnailElements.forEach(thumbnailElement => {
        const flip = Math.random() < flipChance;
        applyOverlay(thumbnailElement, flip);
    });
}

// MAIN
function Main() {
    console.log(1);

    if (extensionIsDisabled) {
        console.info(`${EXTENSION_NAME} is disabled.`);
        return;
    }

    console.log(2);

    setInterval(applyOverlayToThumbnails, 100);

    console.log(
        `${EXTENSION_NAME} Loaded Successfully. (no file loading mode)`
    );
}

Main();