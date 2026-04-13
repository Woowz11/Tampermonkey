console.log("lity LOADED", location.href);

const EXTENSION_NAME = chrome.runtime.getManifest().name;

const OVERLAY_IMAGES = 7;

function applyOverlay(thumbnailElement) {
	const overlayImage = document.createElement("img");
	overlayImage.id = EXTENSION_NAME;

	const videoID = getVideoId(thumbnailElement);

	if(!videoID){ return; }

	const imageIndex = seededRandom(videoID);
	overlayImage.src = `https://raw.githubusercontent.com/Woowz11/woowzsite/refs/heads/main/source/GOLUPREVIEW/${imageIndex}.png`;

	overlayImage.style.position = "absolute";
	overlayImage.style.top = overlayImage.style.left = "50%";
	overlayImage.style.width = "100%";
	overlayImage.style.transform = "translate(-50%, -50%)";

	overlayImage.style.zIndex = "0";

	thumbnailElement.parentElement.insertBefore(overlayImage,thumbnailElement.nextSibling);
}

function getVideoId(el) {
	const a = el.closest("a[href]");

	if (!a) return null;

	const href = a.getAttribute("href");

	if (href.startsWith("/shorts/")) {
		return null;
	}

	if (href.startsWith("/watch")) {
		const url = new URL("https://youtube.com" + href);
		return url.searchParams.get("v");
	}

	return null;
}

function hashCode(str) {
	let h = 2166136261;

	for (let i = 0; i < str.length; i++) {
		h ^= str.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}

	h += h << 13;
	h ^= h >>> 7;
	h += h << 3;
	h ^= h >>> 17;
	h += h << 5;

	return h >>> 0;
}

function mulberry32(seed) {
	return function() {
		let t = seed += 0x6D2B79F5;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function seededRandom(str) {
	const seed = hashCode(str);
	const rand = mulberry32(seed);

	return Math.floor(rand() * OVERLAY_IMAGES) + 1;
}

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

function applyOverlayToThumbnails() {
	const thumbnailElements = FindThumbnails();

	thumbnailElements.forEach(thumbnailElement => {
		applyOverlay(thumbnailElement);
	});
}

function Main() {
	setInterval(applyOverlayToThumbnails, 100);

	console.log(
		`${EXTENSION_NAME} Loaded Successfully. (no file loading mode)`
	);
}

Main();