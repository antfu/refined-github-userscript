// ==UserScript==
// @name         Refined GitHub Userscript
// @namespace    https://github.com/antfu/refined-github-userscript
// @version      0.1.0
// @description  All-in-one GitHub userscript combining Image Lightbox, Refined Notifications, and Last Read Indicator.
// @author       Anthony Fu (https://github.com/antfu)
// @license      MIT
// @homepageURL  https://github.com/antfu/refined-github-userscript
// @supportURL   https://github.com/antfu/refined-github-userscript/issues
// @downloadURL  https://raw.githubusercontent.com/antfu/refined-github-userscript/main/index.user.js
// @updateURL    https://raw.githubusercontent.com/antfu/refined-github-userscript/main/index.user.js
// @match        https://github.com/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=github.com
// @grant        window.close
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// ==/UserScript==


(function() {

// src/core/options.ts
	const registry = /* @__PURE__ */ new Map();
	function formatMenuLabel(title, enabled) {
		return `${title}: ${enabled ? "✅" : "❌"}`;
	}
	function reloadPageSafely() {
		try {
			globalThis.location?.reload();
		} catch {}
	}
	function useOption(key, title, defaultValue, config = {}) {
		const existing = registry.get(key);
		if (existing) {
			if (config.onChange) existing.listeners.add(config.onChange);
			return existing.ref;
		}
		let currentValue = typeof GM_getValue === "function" ? Boolean(GM_getValue(key, defaultValue)) : defaultValue;
		const listeners = /* @__PURE__ */ new Set();
		if (config.onChange) listeners.add(config.onChange);
		const entry = {
			reload: config.reload ?? true,
			listeners,
			ref: {
				get value() {
					return currentValue;
				},
				set value(next) {
					currentValue = Boolean(next);
					if (typeof GM_setValue === "function") GM_setValue(key, currentValue);
					entry.reregister();
					for (const listener of entry.listeners) listener(currentValue);
					if (entry.reload) reloadPageSafely();
				}
			},
			reregister() {
				if (typeof GM_registerMenuCommand !== "function") return;
				if (entry.commandId !== void 0 && typeof GM_unregisterMenuCommand === "function") GM_unregisterMenuCommand(entry.commandId);
				const id = GM_registerMenuCommand(formatMenuLabel(title, currentValue), () => {
					entry.ref.value = !currentValue;
				});
				if (id !== void 0) entry.commandId = id;
			}
		};
		entry.reregister();
		registry.set(key, entry);
		return entry.ref;
	}

// src/core/feature.ts
	function defineFeature(definition) {
		return definition;
	}
	function createFeatureManager(features, options = {}) {
		const getUrl = options.getUrl ?? (() => new URL(globalThis.location.href));
		const cleanups = /* @__PURE__ */ new Map();
		const featureToggles = /* @__PURE__ */ new Map();
		let previousUrl;
		let started = false;
		let stopListeners;
		function runFeatureCleanup(id) {
			const cleanup = cleanups.get(id);
			if (!cleanup) return;
			cleanups.delete(id);
			cleanup();
		}
		function run() {
			const url = getUrl();
			for (const feature of features) {
				runFeatureCleanup(feature.id);
				const toggle = featureToggles.get(feature.id);
				if (toggle && !toggle.value) continue;
				if (!feature.match(url)) continue;
				const cleanup = feature.setup({
					url,
					previousUrl
				});
				if (typeof cleanup === "function") cleanups.set(feature.id, cleanup);
			}
			previousUrl = url;
		}
		for (const feature of features) {
			const toggle = useOption(feature.optionKey, `Feature: ${feature.name}`, true, {
				reload: false,
				onChange: () => {
					if (started) run();
				}
			});
			featureToggles.set(feature.id, toggle);
			feature.registerOptions?.();
		}
		function stop() {
			if (!started) return;
			started = false;
			stopListeners?.();
			stopListeners = void 0;
			for (const feature of features) runFeatureCleanup(feature.id);
			previousUrl = void 0;
		}
		function start() {
			if (started) return stop;
			started = true;
			let lastHref = getUrl().href;
			const onNavigate = () => {
				lastHref = getUrl().href;
				run();
			};
			const onPossibleUrlChange = () => {
				const nextHref = getUrl().href;
				if (nextHref !== lastHref) {
					lastHref = nextHref;
					run();
				}
			};
			document.addEventListener("pjax:end", onNavigate);
			document.addEventListener("turbo:render", onNavigate);
			document.addEventListener("turbo:load", onNavigate);
			globalThis.addEventListener("popstate", onPossibleUrlChange);
			const originalPushState = globalThis.history?.pushState;
			const originalReplaceState = globalThis.history?.replaceState;
			if (globalThis.history && originalPushState && originalReplaceState) {
				globalThis.history.pushState = function patchedPushState(...args) {
					const result = originalPushState.apply(this, args);
					onPossibleUrlChange();
					return result;
				};
				globalThis.history.replaceState = function patchedReplaceState(...args) {
					const result = originalReplaceState.apply(this, args);
					onPossibleUrlChange();
					return result;
				};
			}
			stopListeners = () => {
				document.removeEventListener("pjax:end", onNavigate);
				document.removeEventListener("turbo:render", onNavigate);
				document.removeEventListener("turbo:load", onNavigate);
				globalThis.removeEventListener("popstate", onPossibleUrlChange);
				if (globalThis.history && originalPushState && originalReplaceState) {
					globalThis.history.pushState = originalPushState;
					globalThis.history.replaceState = originalReplaceState;
				}
			};
			run();
			return stop;
		}
		return {
			run,
			start,
			stop
		};
	}

// src/core/style.ts
	function injectStyle(id, css) {
		document.querySelector(`style[data-rgu-style="${id}"]`)?.remove();
		const style = document.createElement("style");
		style.dataset.rguStyle = id;
		style.textContent = css;
		(document.head || document.documentElement).append(style);
		return () => {
			style.remove();
		};
	}

// src/features/image-lightbox/constants.ts
	const LIGHTBOX_STYLE_ID = "image-lightbox";
	const LIGHTBOX_CLASS = "rgu-image-lightbox";
	const LIGHTBOX_ACTIVE_CLASS = "rgu-image-lightbox-active";
	const LIGHTBOX_OPEN_CLASS = "rgu-image-lightbox-open";
	const MARKDOWN_BODY_SELECTORS = [".markdown-body", "[data-testid=\"markdown-body\"]"];
	const MARKDOWN_BODY_SELECTOR = MARKDOWN_BODY_SELECTORS.join(", ");
	const TITLE_SEPARATOR = " · ";
	const HEADING_SELECTOR = "h1, h2, h3, h4, h5, h6";
	const BLOCK_CONTAINER_SELECTOR = "p, li, blockquote, div";
	const IMAGE_EXTENSION_PATTERN = /\.(?:png|jpe?g|gif|webp|avif|bmp|ico|tiff?|heic|svg)$/i;
	const GITHUB_IMAGE_HOSTS = /* @__PURE__ */ new Set([
		"user-images.githubusercontent.com",
		"private-user-images.githubusercontent.com",
		"camo.githubusercontent.com",
		"raw.githubusercontent.com",
		"cloud.githubusercontent.com",
		"objects.githubusercontent.com"
	]);
	const BADGE_HOSTS = /* @__PURE__ */ new Set([
		"img.shields.io",
		"shields.io",
		"badgen.net",
		"flat.badgen.net",
		"badge.fury.io"
	]);
	const GITHUB_ASSET_PATH_PATTERNS = [
		/^\/user-attachments\/assets\/.+/i,
		/^\/[^/]+\/[^/]+\/assets\/.+/i,
		/^\/[^/]+\/[^/]+\/raw\/.+/i,
		/^\/[^/]+\/[^/]+\/blob\/.+\.(?:png|jpe?g|gif|webp|avif|bmp|ico|tiff?|heic|svg)$/i
	];
	const GENERIC_ALT_PATTERNS = [
		/^(?:image|img|photo|picture|screen\s?shot|capture|attachment|preview|untitled|figure)(?:(?:\s*[#\-_]\s*|\s+)\d+|\d+)?(?:\.[0-9a-z]{2,5})?$/i,
		/^(?:screen\s?shot|cleanshot|pasted\s+image|scr|img)[\s\-_]+\d{4}[\s\-._]\d{2}[\s\-._]\d{2}/i,
		/^(?:img|dsc|pxl|scr)[-_]\d{3,}/i,
		/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}(?:\.[0-9a-z]{2,5})?$/i,
		/^[\da-f]{16,}(?:\.[0-9a-z]{2,5})?$/i
	];
	const MAX_TABLE_GRID_WRITES = 1e4;

// src/features/image-lightbox/helpers.ts
	function normalizeWhitespace(text) {
		return text.replaceAll(/\s+/g, " ").trim();
	}
	function nonEmpty(value) {
		return value && value.length > 0 ? value : void 0;
	}
	function tryParseUrl(raw, baseUrl = "https://github.com") {
		try {
			return new URL(raw, baseUrl);
		} catch {
			return;
		}
	}
	function normalizeUrlForComparison(raw, baseUrl) {
		if (!raw) return void 0;
		const trimmed = raw.trim();
		if (!trimmed) return void 0;
		const parsed = tryParseUrl(trimmed, baseUrl);
		if (!parsed) return trimmed;
		parsed.hash = "";
		return parsed.href;
	}
	function isBadgeOrIconUrl(rawUrl, baseUrl = "https://github.com") {
		const parsed = tryParseUrl(rawUrl, baseUrl);
		if (!parsed) return false;
		const host = parsed.hostname.toLowerCase();
		if (host === "avatars.githubusercontent.com" || BADGE_HOSTS.has(host)) return true;
		return host === "github.githubassets.com" && parsed.pathname.includes("/images/icons/emoji/");
	}
	function isImageAnchorHref(href, imageUrls, baseUrl = "https://github.com") {
		const trimmed = href.trim();
		if (!trimmed || trimmed === "#" || /^data:image\//i.test(trimmed)) return true;
		const normalizedHref = normalizeUrlForComparison(trimmed, baseUrl);
		const candidates = [
			imageUrls.currentSrc,
			imageUrls.src,
			imageUrls.canonicalSrc
		].map((candidate) => normalizeUrlForComparison(candidate, baseUrl)).filter((value) => value !== void 0);
		if (normalizedHref && candidates.includes(normalizedHref)) return true;
		const parsed = tryParseUrl(trimmed, baseUrl);
		if (!parsed || parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
		const host = parsed.hostname.toLowerCase();
		if (GITHUB_IMAGE_HOSTS.has(host) || /^github-production-user-asset-[^.]+\.s3\.amazonaws\.com$/.test(host)) return true;
		if (host === "github.com" || host.endsWith(".github.com")) {
			if (GITHUB_ASSET_PATH_PATTERNS.some((pattern) => pattern.test(parsed.pathname))) return true;
			const rawParameter = parsed.searchParams.get("raw");
			if ((rawParameter === "true" || rawParameter === "1") && IMAGE_EXTENSION_PATTERN.test(parsed.pathname)) return true;
		}
		return IMAGE_EXTENSION_PATTERN.test(parsed.pathname);
	}
	function isTinyOrBadgeDimensions(width, height) {
		if (width <= 0 || height <= 0) return false;
		return width <= 32 && height <= 32 || height <= 24 && width <= 240;
	}
	function hasExcludedImageClass(classNames) {
		if (!classNames) return false;
		return classNames.some((name) => name === "emoji" || name === "avatar" || name.startsWith("avatar-"));
	}
	function hasTinyImageDimensions(input) {
		const renderedWidth = input.renderedWidth ?? 0;
		const renderedHeight = input.renderedHeight ?? 0;
		if (isTinyOrBadgeDimensions(renderedWidth, renderedHeight)) return true;
		const naturalWidth = input.naturalWidth ?? 0;
		const naturalHeight = input.naturalHeight ?? 0;
		return renderedWidth === 0 && renderedHeight === 0 && isTinyOrBadgeDimensions(naturalWidth, naturalHeight);
	}
	function isEligibleLightboxImageInfo(input) {
		if (!input.inMarkdownBody || input.inEmojiElement === true || input.inInteractiveControl === true || input.isHidden === true) return false;
		const activeSource = (nonEmpty(input.currentSrc) ?? input.src).trim();
		if (!activeSource || hasExcludedImageClass(input.classNames)) return false;
		const baseUrl = input.baseUrl ?? "https://github.com";
		if (isBadgeOrIconUrl(activeSource, baseUrl) || Boolean(input.canonicalSrc) && isBadgeOrIconUrl(input.canonicalSrc, baseUrl)) return false;
		if (input.anchorHref !== void 0 && !isImageAnchorHref(input.anchorHref, {
			src: input.src,
			currentSrc: input.currentSrc,
			canonicalSrc: input.canonicalSrc
		}, baseUrl)) return false;
		return !hasTinyImageDimensions(input);
	}
	function isParentheticalNoise(inner) {
		const trimmed = inner.trim();
		if (!trimmed || trimmed.startsWith("/") || trimmed.includes("://")) return true;
		if (/[&?][^\s&=?]+=/.test(trimmed)) return true;
		return /^\.{0,2}\/[\w\-./]+$/.test(trimmed) || /^[\w\-.]+(?:\/[\w\-.]+)+\.[0-9a-z]{1,6}$/i.test(trimmed);
	}
	function cleanHeadingText(raw) {
		let text = normalizeWhitespace(raw);
		if (!text) return "";
		if (text.endsWith(")")) {
			const openIndex = text.lastIndexOf("(");
			if (openIndex > 0 && text.indexOf(")", openIndex) === text.length - 1) {
				const prefix = text.slice(0, openIndex).trim();
				const inner = text.slice(openIndex + 1, -1);
				if (prefix && isParentheticalNoise(inner)) text = prefix;
			}
		}
		return text.replace(/[:：]\s*$/, "").trim();
	}
	function isGenericAltText(alt) {
		const cleaned = normalizeWhitespace(alt);
		if (!cleaned) return true;
		return GENERIC_ALT_PATTERNS.some((pattern) => pattern.test(cleaned));
	}
	function dedupeTitleSegments(rawSegments) {
		const result = [];
		const seen = /* @__PURE__ */ new Set();
		for (const raw of rawSegments) {
			if (!raw) continue;
			const cleaned = normalizeWhitespace(raw);
			if (!cleaned) continue;
			const key = cleaned.toLowerCase();
			if (seen.has(key)) continue;
			seen.add(key);
			result.push(cleaned);
		}
		return result;
	}
	function placeCellInGrid(grid, placed, rowSpan, totalWrites) {
		let writes = totalWrites;
		for (let deltaRow = 0; deltaRow < rowSpan; deltaRow++) {
			const targetRow = placed.rowIndex + deltaRow;
			let rowMap = grid[targetRow];
			if (!rowMap) {
				rowMap = /* @__PURE__ */ new Map();
				grid[targetRow] = rowMap;
			}
			for (let deltaColumn = 0; deltaColumn < placed.colSpan; deltaColumn++) {
				if (writes >= 1e4) return void 0;
				writes++;
				const targetColumn = placed.colStart + deltaColumn;
				if (!rowMap.has(targetColumn)) rowMap.set(targetColumn, placed);
			}
		}
		return writes;
	}
	function findSectionEnd(rows, startIndex) {
		const section = rows[startIndex].section;
		let end = startIndex + 1;
		while (end < rows.length && rows[end].section === section) end++;
		return end;
	}
	function nextFreeColumn(rowMap, startColumn) {
		let column = startColumn;
		while (rowMap.has(column)) column++;
		return column;
	}
	function buildTableGrid(table, targetRowIndex, targetCellIndex) {
		const grid = [];
		let targetPlaced;
		let totalWrites = 0;
		let sectionEnd = 0;
		for (const [rowIndex, row] of table.rows.entries()) {
			grid[rowIndex] ??= /* @__PURE__ */ new Map();
			const currentRow = grid[rowIndex];
			let column = 0;
			if (rowIndex >= sectionEnd) sectionEnd = findSectionEnd(table.rows, rowIndex);
			for (const [cellIndex, cell] of row.cells.entries()) {
				column = nextFreeColumn(currentRow, column);
				const colSpan = Math.min(64, Math.max(1, Math.floor(cell.colspan || 1)));
				const rowSpan = Math.min(sectionEnd - rowIndex, Math.max(1, Math.floor(cell.rowspan || 1)));
				const placed = {
					cell,
					rowIndex,
					colStart: column,
					colSpan
				};
				if (rowIndex === targetRowIndex && cellIndex === targetCellIndex) targetPlaced = placed;
				const nextWrites = placeCellInGrid(grid, placed, rowSpan, totalWrites);
				if (nextWrites === void 0) return void 0;
				totalWrites = nextWrites;
				column += colSpan;
			}
		}
		return {
			grid,
			targetPlaced
		};
	}
	function getHeaderRowIndices(table) {
		const explicitIndices = [];
		for (const [rowIndex, row] of table.rows.entries()) if (row.section === "thead") explicitIndices.push(rowIndex);
		if (explicitIndices.length > 0) return explicitIndices;
		const firstRow = table.rows[0];
		if (firstRow && firstRow.cells.length > 0 && firstRow.cells.every((cell) => cell.isHeader && !cell.hasEligibleImage)) return [0];
		return [];
	}
	function collectColumnHeaders(grid, headerRowIndices, targetRowIndex, targetPlaced) {
		const colHeaders = [];
		const colEnd = targetPlaced.colStart + targetPlaced.colSpan;
		for (const headerRowIndex of headerRowIndices) {
			if (headerRowIndex === targetRowIndex) continue;
			const rowMap = grid[headerRowIndex];
			if (!rowMap) continue;
			const visitedInRow = /* @__PURE__ */ new Set();
			for (let column = targetPlaced.colStart; column < colEnd; column++) {
				const headerPlaced = rowMap.get(column);
				if (!headerPlaced || visitedInRow.has(headerPlaced) || headerPlaced.cell.hasEligibleImage) continue;
				visitedInRow.add(headerPlaced);
				const text = cleanHeadingText(headerPlaced.cell.text);
				if (text) colHeaders.push(text);
			}
		}
		return dedupeTitleSegments(colHeaders);
	}
	function findRowLabel(rowMap, targetColStart) {
		if (!rowMap) return void 0;
		const visitedRowCells = /* @__PURE__ */ new Set();
		for (let column = 0; column < targetColStart; column++) {
			const candidate = rowMap.get(column);
			if (!candidate || visitedRowCells.has(candidate) || candidate.cell.hasEligibleImage) continue;
			visitedRowCells.add(candidate);
			const text = cleanHeadingText(candidate.cell.text);
			if (text) return text;
		}
	}
	function resolveTableCellLabels(table, targetRowIndex, targetCellIndex) {
		const built = buildTableGrid(table, targetRowIndex, targetCellIndex);
		if (!built?.targetPlaced) return {
			rowLabel: void 0,
			colHeaders: [],
			cellText: void 0
		};
		const { grid, targetPlaced } = built;
		const colHeaders = collectColumnHeaders(grid, getHeaderRowIndices(table), targetRowIndex, targetPlaced);
		return {
			rowLabel: findRowLabel(grid[targetRowIndex], targetPlaced.colStart),
			colHeaders,
			cellText: nonEmpty(cleanHeadingText(targetPlaced.cell.text))
		};
	}
	function buildLightboxTitleSegments(context) {
		const dedupedStructural = dedupeTitleSegments([
			...context.summaryBeforeHeading ? [context.summary, context.heading] : [context.heading, context.summary],
			context.boldLead,
			context.figcaption,
			context.rowLabel,
			...context.colHeaders ?? [],
			context.cellText
		].map((part) => part ? cleanHeadingText(part) : void 0));
		const cleanedAlt = context.alt ? normalizeWhitespace(context.alt) : "";
		if (dedupedStructural.length > 0) {
			if (cleanedAlt && !isGenericAltText(cleanedAlt)) {
				const joinedLower = dedupedStructural.join(" ").toLowerCase();
				if (cleanedAlt.toLowerCase() !== joinedLower) return dedupeTitleSegments([...dedupedStructural, cleanedAlt]);
			}
			return dedupedStructural;
		}
		return cleanedAlt ? [cleanedAlt] : [];
	}
	function isElementHidden(element) {
		if (element.closest("details:not([open])") && !element.closest("summary")) return true;
		let current = element;
		while (current) {
			if (current.hasAttribute("hidden")) return true;
			if (typeof globalThis.getComputedStyle === "function" && current instanceof HTMLElement) {
				const style = globalThis.getComputedStyle(current);
				if (style.display === "none" || style.visibility === "hidden") return true;
			}
			if (current.matches(MARKDOWN_BODY_SELECTOR)) break;
			current = current.parentElement;
		}
		return false;
	}
	function isEligibleLightboxImage(image, container) {
		if (!container.contains(image) || image.closest(`.${"rgu-image-lightbox"}`)) return false;
		const anchor = image.closest("a[href]");
		const rect = image.getBoundingClientRect();
		return isEligibleLightboxImageInfo({
			src: image.getAttribute("src") ?? image.src,
			currentSrc: nonEmpty(image.currentSrc) ?? image.src,
			canonicalSrc: image.getAttribute("data-canonical-src") ?? void 0,
			anchorHref: anchor?.getAttribute("href") ?? void 0,
			classNames: [...image.classList],
			inMarkdownBody: true,
			inEmojiElement: image.closest("g-emoji") !== null,
			inInteractiveControl: image.closest("button, summary") !== null,
			isHidden: isElementHidden(image),
			naturalWidth: image.naturalWidth,
			naturalHeight: image.naturalHeight,
			renderedWidth: rect.width,
			renderedHeight: rect.height,
			baseUrl: typeof globalThis.location === "object" ? globalThis.location.origin : "https://github.com"
		});
	}
	function getHeadingTextFromBlock(block) {
		if (/^H[1-6]$/.test(block.tagName)) return nonEmpty(block.textContent);
		if (block.classList.contains("markdown-heading")) return nonEmpty(block.querySelector(HEADING_SELECTOR)?.textContent);
	}
	function getBoldLeadTextFromParagraph(paragraph) {
		if (paragraph.tagName !== "P" || paragraph.querySelector("img")) return void 0;
		const fullText = normalizeWhitespace(paragraph.textContent ?? "");
		if (!fullText || fullText.length > 120) return void 0;
		const boldNodes = [...paragraph.querySelectorAll("strong, b")];
		if (boldNodes.length === 0) return void 0;
		return normalizeWhitespace(boldNodes.map((node) => node.textContent ?? "").join(" ")) === fullText ? fullText : void 0;
	}
	function findInlineBoldLead(image) {
		const paragraph = image.closest("p");
		if (!paragraph) return void 0;
		const strong = paragraph.querySelector("strong, b");
		if (!strong) return void 0;
		if ((strong.compareDocumentPosition(image) & Node.DOCUMENT_POSITION_FOLLOWING) === 0) return void 0;
		const text = normalizeWhitespace(strong.textContent ?? "");
		return text && text.length <= 100 ? text : void 0;
	}
	function findPrecedingHeadingAndLead(anchorElement, stopBoundary) {
		let heading;
		let headingElement;
		let boldLead;
		let current = anchorElement;
		let checkedImmediateSibling = false;
		while (current && current !== stopBoundary) {
			let sibling = current.previousElementSibling;
			while (sibling) {
				if (sibling.tagName === "HR") return {
					heading,
					headingElement,
					boldLead
				};
				const headingText = getHeadingTextFromBlock(sibling);
				if (headingText) {
					heading = headingText;
					headingElement = sibling;
					return {
						heading,
						headingElement,
						boldLead
					};
				}
				if (!checkedImmediateSibling) {
					boldLead = getBoldLeadTextFromParagraph(sibling);
					checkedImmediateSibling = true;
				}
				sibling = sibling.previousElementSibling;
			}
			current = current.parentElement;
		}
		return {
			heading,
			headingElement,
			boldLead
		};
	}
	function buildTableModelFromDom(table, targetCell, markdownBody) {
		const rows = [];
		let targetRowIndex = -1;
		let targetCellIndex = -1;
		for (const tableRow of table.rows) {
			const parentTag = tableRow.parentElement?.tagName.toLowerCase();
			let section = "tbody";
			if (parentTag === "thead") section = "thead";
			else if (parentTag === "tfoot") section = "tfoot";
			const cells = [];
			const domCells = [...tableRow.cells];
			for (const [cellIndex, cell] of domCells.entries()) {
				if (cell === targetCell) {
					targetRowIndex = rows.length;
					targetCellIndex = cellIndex;
				}
				const hasEligibleImage = [...cell.querySelectorAll("img")].some((image) => isEligibleLightboxImage(image, markdownBody));
				cells.push({
					text: cell.textContent ?? "",
					isHeader: cell.tagName === "TH",
					hasEligibleImage,
					colspan: cell.colSpan || 1,
					rowspan: cell.rowSpan || 1
				});
			}
			rows.push({
				section,
				cells
			});
		}
		return {
			model: { rows },
			targetRowIndex,
			targetCellIndex
		};
	}
	function getContainedClosest(selector, image, markdownBody) {
		const match = image.closest(selector);
		return match && markdownBody.contains(match) ? match : void 0;
	}
	function resolveAnchorAndTableLabels(image, markdownBody, figure) {
		const cell = getContainedClosest("td, th", image, markdownBody);
		const table = cell?.closest("table");
		if (cell && table && markdownBody.contains(table)) {
			const anchor = table.closest("markdown-accessiblity-table") ?? table;
			const { model, targetRowIndex, targetCellIndex } = buildTableModelFromDom(table, cell, markdownBody);
			return {
				anchor,
				inTable: true,
				tableLabels: resolveTableCellLabels(model, targetRowIndex, targetCellIndex)
			};
		}
		const candidateBlock = image.closest(BLOCK_CONTAINER_SELECTOR);
		return {
			anchor: figure ?? (candidateBlock && candidateBlock !== markdownBody && markdownBody.contains(candidateBlock) ? candidateBlock : image),
			inTable: false,
			tableLabels: {}
		};
	}
	function extractLightboxTitleSegments(image, markdownBody) {
		const inDetails = getContainedClosest("details", image, markdownBody);
		const summaryText = inDetails ? nonEmpty(inDetails.querySelector(":scope > summary")?.textContent) : void 0;
		const figure = getContainedClosest("figure", image, markdownBody);
		const figcaptionText = figure ? nonEmpty(figure.querySelector("figcaption")?.textContent) : void 0;
		const { anchor, inTable, tableLabels } = resolveAnchorAndTableLabels(image, markdownBody, figure);
		const { heading, headingElement, boldLead } = findPrecedingHeadingAndLead(anchor, markdownBody);
		return buildLightboxTitleSegments({
			heading,
			summary: summaryText,
			summaryBeforeHeading: Boolean(inDetails && headingElement && inDetails.contains(headingElement)),
			boldLead: boldLead ?? (inTable ? void 0 : findInlineBoldLead(image)),
			figcaption: figcaptionText,
			...tableLabels,
			alt: image.alt
		});
	}
	function collectLightboxItems(container) {
		const images = [...container.querySelectorAll("img")];
		const items = [];
		for (const image of images) {
			if (!isEligibleLightboxImage(image, container)) continue;
			const source = (nonEmpty(image.currentSrc) ?? image.src).trim();
			if (!source) continue;
			const openUrl = nonEmpty(image.closest("a[href]")?.href) ?? source;
			const segments = extractLightboxTitleSegments(image, container);
			items.push({
				element: image,
				src: source,
				openUrl,
				title: segments.join(TITLE_SEPARATOR),
				segments,
				alt: image.alt.trim()
			});
		}
		return items;
	}

// src/features/image-lightbox/icons.ts
	const SVG_NS = "http://www.w3.org/2000/svg";
	const ICON_PATHS = {
		chevronLeft: ["M9.78 12.78a.75.75 0 0 1-1.06 0L4.47 8.53a.75.75 0 0 1 0-1.06l4.25-4.25a.751.751 0 0 1 1.042.018.751.751 0 0 1 .018 1.042L6.06 8l3.72 3.72a.75.75 0 0 1 0 1.06Z"],
		chevronRight: ["M6.22 3.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L9.94 8 6.22 4.28a.75.75 0 0 1 0-1.06Z"],
		linkExternal: ["M3.75 2h3.5a.75.75 0 0 1 0 1.5h-3.5a.25.25 0 0 0-.25.25v8.5c0 .138.112.25.25.25h8.5a.25.25 0 0 0 .25-.25v-3.5a.75.75 0 0 1 1.5 0v3.5A1.75 1.75 0 0 1 12.25 14h-8.5A1.75 1.75 0 0 1 2 12.25v-8.5C2 2.784 2.784 2 3.75 2Zm6.854-1h4.146a.25.25 0 0 1 .25.25v4.146a.25.25 0 0 1-.427.177L13.03 4.03 9.28 7.78a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042l3.75-3.75-1.543-1.543A.25.25 0 0 1 10.604 1Z"],
		close: ["M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.749.749 0 0 1 1.275.326.749.749 0 0 1-.215.734L9.06 8l3.22 3.22a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215L8 9.06l-3.22 3.22a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z"],
		zoomIn: ["M3.75 7.5a.75.75 0 0 1 .75-.75h2.25V4.5a.75.75 0 0 1 1.5 0v2.25h2.25a.75.75 0 0 1 0 1.5H8.25v2.25a.75.75 0 0 1-1.5 0V8.25H4.5a.75.75 0 0 1-.75-.75Z", "M7.5 0a7.5 7.5 0 0 1 5.807 12.247l2.473 2.473a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215l-2.473-2.473A7.5 7.5 0 1 1 7.5 0Zm0 1.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z"],
		zoomOut: ["M4.5 6.75a.75.75 0 0 0 0 1.5h6a.75.75 0 0 0 0-1.5h-6Z", "M7.5 0a7.5 7.5 0 0 1 5.807 12.247l2.473 2.473a.749.749 0 0 1-.326 1.275.749.749 0 0 1-.734-.215l-2.473-2.473A7.5 7.5 0 1 1 7.5 0Zm0 1.5a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z"]
	};
	function createIcon(name, size = 16) {
		const svg = document.createElementNS(SVG_NS, "svg");
		svg.setAttribute("viewBox", "0 0 16 16");
		svg.setAttribute("width", String(size));
		svg.setAttribute("height", String(size));
		svg.setAttribute("aria-hidden", "true");
		svg.setAttribute("fill", "currentColor");
		for (const d of ICON_PATHS[name]) {
			const path = document.createElementNS(SVG_NS, "path");
			path.setAttribute("d", d);
			svg.append(path);
		}
		return svg;
	}

// src/features/image-lightbox/lightbox.ts
	let activeLightbox;
	function isLightboxOpen() {
		return activeLightbox !== void 0;
	}
	function createEl(tag, className) {
		const el = document.createElement(tag);
		if (className) el.className = className;
		return el;
	}
	function renderTitle(titleElement, item) {
		titleElement.replaceChildren();
		titleElement.title = item.title;
		if (item.segments.length === 0) {
			titleElement.hidden = true;
			return;
		}
		titleElement.hidden = false;
		for (const [index, segment] of item.segments.entries()) {
			if (index > 0) {
				const separator = createEl("span", `${LIGHTBOX_CLASS}-separator`);
				separator.textContent = TITLE_SEPARATOR;
				titleElement.append(separator);
			}
			const span = createEl("span", index === item.segments.length - 1 ? `${LIGHTBOX_CLASS}-segment-last` : void 0);
			span.textContent = segment;
			titleElement.append(span);
		}
	}
	function applyZoomState(state, zoomed) {
		state.zoomed = zoomed;
		state.stageElement.classList.toggle(`${LIGHTBOX_CLASS}-zoomed`, zoomed);
		state.zoomButton.replaceChildren(createIcon(zoomed ? "zoomOut" : "zoomIn"));
		state.zoomButton.setAttribute("aria-label", zoomed ? "Zoom out" : "Zoom in");
		state.zoomButton.title = zoomed ? "Fit to viewport" : "Zoom in";
		state.zoomButton.setAttribute("aria-pressed", String(zoomed));
		if (!zoomed) {
			state.imageElement.style.width = "";
			state.stageElement.scrollTo?.(0, 0);
			return;
		}
		const stageRect = state.stageElement.getBoundingClientRect();
		const { naturalWidth, naturalHeight } = state.imageElement;
		if (naturalWidth > 0 && naturalHeight > 0 && naturalWidth <= stageRect.width - 64 && naturalHeight <= stageRect.height - 64) state.imageElement.style.width = `${Math.round(naturalWidth * 1.5)}px`;
		else state.imageElement.style.width = "";
	}
	function renderActiveItem(state) {
		const item = state.items[state.index];
		if (!item) return;
		applyZoomState(state, false);
		state.imageElement.src = item.src;
		state.imageElement.alt = item.title || item.alt || "Lightbox image";
		state.counterElement.textContent = `${state.index + 1} / ${state.items.length}`;
		renderTitle(state.titleElement, item);
		state.openLink.href = item.openUrl;
		const hasMultiple = state.items.length > 1;
		state.previousButton.hidden = !hasMultiple;
		state.nextButton.hidden = !hasMultiple;
		state.navigationHintElement.hidden = !hasMultiple;
		state.dialog.setAttribute("aria-label", item.title ? `Image lightbox: ${item.title}` : "Image lightbox");
	}
	function stepLightbox(delta) {
		if (!activeLightbox || activeLightbox.items.length <= 1) return;
		const count = activeLightbox.items.length;
		activeLightbox.index = (activeLightbox.index + delta + count) % count;
		renderActiveItem(activeLightbox);
	}
	function closeLightbox() {
		if (!activeLightbox) return;
		const state = activeLightbox;
		activeLightbox = void 0;
		globalThis.removeEventListener("keydown", state.handleKeydown, { capture: true });
		document.documentElement.classList.remove(LIGHTBOX_OPEN_CLASS);
		state.dialog.remove();
		if (state.previousFocus?.isConnected) state.previousFocus.focus({ preventScroll: true });
	}
	function createKbd(text) {
		const kbd = createEl("kbd", `${LIGHTBOX_CLASS}-kbd`);
		kbd.textContent = text;
		return kbd;
	}
	function trapDialogFocus(event, candidates) {
		const focusables = candidates.filter((el) => !el.hidden);
		if (focusables.length === 0) return;
		const current = document.activeElement instanceof HTMLElement ? document.activeElement : void 0;
		const currentIndex = current ? focusables.indexOf(current) : -1;
		const delta = event.shiftKey ? -1 : 1;
		const nextIndex = currentIndex === -1 ? event.shiftKey ? focusables.length - 1 : 0 : (currentIndex + delta + focusables.length) % focusables.length;
		event.preventDefault();
		event.stopPropagation();
		focusables[nextIndex].focus();
	}
	function handleLightboxNavigationKey(event) {
		if (!activeLightbox || activeLightbox.items.length <= 1) return;
		if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
		if (event.key === "ArrowLeft") {
			event.preventDefault();
			event.stopPropagation();
			stepLightbox(-1);
		} else if (event.key === "ArrowRight") {
			event.preventDefault();
			event.stopPropagation();
			stepLightbox(1);
		}
	}
	function openLightbox(items, startIndex, triggerElement) {
		closeLightbox();
		const counterElement = createEl("span", `${LIGHTBOX_CLASS}-counter`);
		const titleElement = createEl("div", `${LIGHTBOX_CLASS}-title`);
		const zoomButton = createEl("button", `${LIGHTBOX_CLASS}-button ${LIGHTBOX_CLASS}-button-icon`);
		zoomButton.type = "button";
		const openLink = createEl("a", `${LIGHTBOX_CLASS}-button`);
		openLink.target = "_blank";
		openLink.rel = "noopener noreferrer";
		openLink.setAttribute("aria-label", "Open image in new tab");
		const openLabel = createEl("span", `${LIGHTBOX_CLASS}-open-label`);
		openLabel.textContent = "Open in new tab";
		openLink.append(createIcon("linkExternal"), openLabel);
		const closeButton = createEl("button", `${LIGHTBOX_CLASS}-button ${LIGHTBOX_CLASS}-button-icon`);
		closeButton.type = "button";
		closeButton.setAttribute("aria-label", "Close lightbox");
		closeButton.title = "Close (Esc)";
		closeButton.append(createIcon("close"));
		const imageElement = createEl("img", `${LIGHTBOX_CLASS}-image`);
		imageElement.draggable = false;
		const stageElement = createEl("div", `${LIGHTBOX_CLASS}-stage`);
		stageElement.append(imageElement);
		const previousButton = createEl("button", `${LIGHTBOX_CLASS}-nav ${LIGHTBOX_CLASS}-prev`);
		previousButton.type = "button";
		previousButton.setAttribute("aria-label", "Previous image");
		previousButton.title = "Previous (←)";
		previousButton.append(createIcon("chevronLeft", 22));
		const nextButton = createEl("button", `${LIGHTBOX_CLASS}-nav ${LIGHTBOX_CLASS}-next`);
		nextButton.type = "button";
		nextButton.setAttribute("aria-label", "Next image");
		nextButton.title = "Next (→)";
		nextButton.append(createIcon("chevronRight", 22));
		const navigationHintElement = createEl("span", `${LIGHTBOX_CLASS}-hint`);
		const navText = createEl("span");
		navText.textContent = "Navigate";
		navigationHintElement.append(createKbd("←"), createKbd("→"), navText);
		const zoomHint = createEl("span", `${LIGHTBOX_CLASS}-hint`);
		zoomHint.textContent = "Click image to zoom";
		const closeHint = createEl("span", `${LIGHTBOX_CLASS}-hint`);
		const closeText = createEl("span");
		closeText.textContent = "Close";
		closeHint.append(createKbd("Esc"), closeText);
		const meta = createEl("div", `${LIGHTBOX_CLASS}-meta`);
		meta.append(counterElement, titleElement);
		const actions = createEl("div", `${LIGHTBOX_CLASS}-actions`);
		actions.append(zoomButton, openLink, closeButton);
		const header = createEl("div", `${LIGHTBOX_CLASS}-header`);
		header.append(meta, actions);
		const footer = createEl("div", `${LIGHTBOX_CLASS}-footer`);
		footer.append(navigationHintElement, zoomHint, closeHint);
		const dialog = createEl("div", LIGHTBOX_CLASS);
		dialog.setAttribute("role", "dialog");
		dialog.setAttribute("aria-modal", "true");
		dialog.setAttribute("aria-label", "Image lightbox");
		dialog.tabIndex = -1;
		dialog.append(header, stageElement, previousButton, nextButton, footer);
		const handleKeydown = (event) => {
			if (!activeLightbox) return;
			if (event.key === "Escape") {
				event.preventDefault();
				event.stopPropagation();
				closeLightbox();
				return;
			}
			if (event.key === "Tab") {
				trapDialogFocus(event, [
					zoomButton,
					openLink,
					closeButton,
					previousButton,
					nextButton
				]);
				return;
			}
			handleLightboxNavigationKey(event);
		};
		const state = {
			dialog,
			counterElement,
			titleElement,
			zoomButton,
			openLink,
			previousButton,
			nextButton,
			navigationHintElement,
			stageElement,
			imageElement,
			items,
			index: startIndex,
			zoomed: false,
			previousFocus: triggerElement,
			handleKeydown
		};
		closeButton.addEventListener("click", closeLightbox);
		previousButton.addEventListener("click", () => stepLightbox(-1));
		nextButton.addEventListener("click", () => stepLightbox(1));
		zoomButton.addEventListener("click", () => applyZoomState(state, !state.zoomed));
		imageElement.addEventListener("click", (event) => {
			event.stopPropagation();
			applyZoomState(state, !state.zoomed);
		});
		stageElement.addEventListener("click", (event) => {
			if (event.target === stageElement) closeLightbox();
		});
		document.documentElement.classList.add(LIGHTBOX_OPEN_CLASS);
		activeLightbox = state;
		renderActiveItem(state);
		document.body.append(dialog);
		globalThis.addEventListener("keydown", handleKeydown, { capture: true });
		requestAnimationFrame(() => {
			dialog.classList.add(`${LIGHTBOX_CLASS}-visible`);
		});
		dialog.focus({ preventScroll: true });
	}
	function isAlteredClick(event) {
		return event.metaKey || event.ctrlKey || event.altKey || event.shiftKey;
	}
	function handleImageClick(event) {
		if (event.defaultPrevented || event.button !== 0 || isAlteredClick(event)) return;
		const target = event.target;
		if (!(target instanceof HTMLImageElement)) return;
		const container = target.closest(MARKDOWN_BODY_SELECTOR);
		if (!container || !isEligibleLightboxImage(target, container)) return;
		const items = collectLightboxItems(container);
		const index = items.findIndex((item) => item.element === target);
		if (index === -1) return;
		event.preventDefault();
		event.stopPropagation();
		openLightbox(items, index, target.closest("a[href]") ?? (document.activeElement instanceof HTMLElement ? document.activeElement : void 0));
	}

// src/features/image-lightbox/styles.ts
	const IMAGE_LIGHTBOX_CSS = `
html.${LIGHTBOX_ACTIVE_CLASS} :is(.markdown-body, [data-testid='markdown-body']) :is(
  a[href*='user-attachments/assets/'] img,
  a[href*='githubusercontent.com/'] img,
  a[href$='.png' i] img,
  a[href$='.jpg' i] img,
  a[href$='.jpeg' i] img,
  a[href$='.gif' i] img,
  a[href$='.webp' i] img,
  a[href$='.avif' i] img,
  :not(a, button, summary, g-emoji) > img
):not(.emoji, .avatar) {
  cursor: zoom-in;
}

html.${LIGHTBOX_OPEN_CLASS},
html.${LIGHTBOX_OPEN_CLASS} body {
  overflow: hidden !important;
}

.${LIGHTBOX_CLASS} {
  --rgu-lightbox-bg: rgb(9 9 11 / 92%);
  --rgu-lightbox-chrome-bg: rgb(9 9 11 / 74%);
  --rgu-lightbox-footer-bg: rgb(9 9 11 / 58%);
  --rgu-lightbox-fg: #fafafa;
  --rgu-lightbox-muted: rgb(255 255 255 / 72%);
  --rgu-lightbox-subtle: rgb(255 255 255 / 46%);
  --rgu-lightbox-border: rgb(255 255 255 / 10%);
  --rgu-lightbox-btn-bg: rgb(255 255 255 / 8%);
  --rgu-lightbox-btn-border: rgb(255 255 255 / 14%);
  --rgu-lightbox-btn-hover: rgb(255 255 255 / 16%);
  --rgu-lightbox-nav-bg: rgb(24 24 27 / 84%);
  --rgu-lightbox-nav-hover: rgb(39 39 42 / 96%);
  --rgu-lightbox-img-outline: rgb(255 255 255 / 12%);
  --rgu-lightbox-shadow: 0 24px 64px rgb(0 0 0 / 65%);

  position: fixed;
  inset: 0;
  z-index: 10000;
  display: flex;
  flex-direction: column;
  background: var(--rgu-lightbox-bg);
  backdrop-filter: blur(12px);
  color: var(--rgu-lightbox-fg);
  font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  opacity: 0;
  transition: opacity 140ms ease-out;
  outline: none;
}

html[data-color-mode='light'] .${LIGHTBOX_CLASS} {
  --rgu-lightbox-bg: rgb(246 248 250 / 94%);
  --rgu-lightbox-chrome-bg: rgb(255 255 255 / 86%);
  --rgu-lightbox-footer-bg: rgb(255 255 255 / 76%);
  --rgu-lightbox-fg: #1f2328;
  --rgu-lightbox-muted: #59636e;
  --rgu-lightbox-subtle: #6e7781;
  --rgu-lightbox-border: rgb(31 35 40 / 12%);
  --rgu-lightbox-btn-bg: rgb(31 35 40 / 5%);
  --rgu-lightbox-btn-border: rgb(31 35 40 / 14%);
  --rgu-lightbox-btn-hover: rgb(31 35 40 / 10%);
  --rgu-lightbox-nav-bg: rgb(255 255 255 / 92%);
  --rgu-lightbox-nav-hover: #ffffff;
  --rgu-lightbox-img-outline: rgb(31 35 40 / 12%);
  --rgu-lightbox-shadow: 0 20px 56px rgb(31 35 40 / 18%);
}

.${LIGHTBOX_CLASS}.${LIGHTBOX_CLASS}-visible {
  opacity: 1;
}

.${LIGHTBOX_CLASS}.${LIGHTBOX_CLASS}-visible .${LIGHTBOX_CLASS}-image {
  scale: 1;
}

.${LIGHTBOX_CLASS} *,
.${LIGHTBOX_CLASS} *::before,
.${LIGHTBOX_CLASS} *::after {
  box-sizing: border-box;
}

.${LIGHTBOX_CLASS}-header {
  flex-shrink: 0;
  height: 56px;
  padding: 0 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  background: var(--rgu-lightbox-chrome-bg);
  border-bottom: 1px solid var(--rgu-lightbox-border);
}

.${LIGHTBOX_CLASS}-meta {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 12px;
}

.${LIGHTBOX_CLASS}-counter {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 24px;
  padding: 0 9px;
  border-radius: 9999px;
  background: var(--rgu-lightbox-btn-bg);
  border: 1px solid var(--rgu-lightbox-btn-border);
  color: var(--rgu-lightbox-fg);
  font-size: 12px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.01em;
}

.${LIGHTBOX_CLASS}-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  font-weight: 500;
  line-height: 1.4;
  color: var(--rgu-lightbox-muted);
}

.${LIGHTBOX_CLASS}-segment-last {
  color: var(--rgu-lightbox-fg);
}

.${LIGHTBOX_CLASS}-separator {
  color: var(--rgu-lightbox-subtle);
}

.${LIGHTBOX_CLASS}-actions {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 8px;
}

.${LIGHTBOX_CLASS}-button {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  padding: 0 11px;
  border-radius: 6px;
  border: 1px solid var(--rgu-lightbox-btn-border);
  background: var(--rgu-lightbox-btn-bg);
  color: var(--rgu-lightbox-fg);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1;
  text-decoration: none;
  cursor: pointer;
  transition: background-color 120ms, border-color 120ms, color 120ms;
}

.${LIGHTBOX_CLASS}-button:hover {
  background-color: var(--rgu-lightbox-btn-hover);
  border-color: var(--rgu-lightbox-btn-border);
  color: var(--rgu-lightbox-fg);
  text-decoration: none;
}

.${LIGHTBOX_CLASS}-button:focus-visible,
.${LIGHTBOX_CLASS}-nav:focus-visible {
  outline: 2px solid var(--focus-outlineColor, #2f81f7);
  outline-offset: 2px;
}

.${LIGHTBOX_CLASS}-button-icon {
  width: 32px;
  padding: 0;
}

.${LIGHTBOX_CLASS}-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px 76px;
  overflow: hidden;
  user-select: none;
}

.${LIGHTBOX_CLASS}-stage.${LIGHTBOX_CLASS}-zoomed {
  overflow: auto;
  align-items: flex-start;
  justify-content: safe center;
  padding: 32px;
}

.${LIGHTBOX_CLASS}-stage.${LIGHTBOX_CLASS}-zoomed .${LIGHTBOX_CLASS}-image {
  max-width: none;
  max-height: none;
  cursor: zoom-out;
  scale: none;
}

.${LIGHTBOX_CLASS}-image {
  display: block;
  max-width: 100%;
  max-height: 100%;
  width: auto;
  height: auto;
  object-fit: contain;
  border-radius: 8px;
  background-color: var(--rgu-lightbox-btn-bg);
  outline: 1px solid var(--rgu-lightbox-img-outline);
  box-shadow: var(--rgu-lightbox-shadow);
  cursor: zoom-in;
  scale: 0.985;
  transition: scale 140ms ease-out;
}

.${LIGHTBOX_CLASS}-nav {
  position: fixed;
  top: 50%;
  translate: 0 -50%;
  z-index: 2;
  width: 44px;
  height: 44px;
  padding: 0;
  border-radius: 9999px;
  border: 1px solid var(--rgu-lightbox-btn-border);
  background-color: var(--rgu-lightbox-nav-bg);
  color: var(--rgu-lightbox-fg);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: 0 8px 24px rgb(0 0 0 / 28%);
  transition: background-color 120ms, border-color 120ms, scale 120ms;
}

.${LIGHTBOX_CLASS}-nav:hover {
  background-color: var(--rgu-lightbox-nav-hover);
  scale: 1.04;
}

.${LIGHTBOX_CLASS}-nav[hidden],
.${LIGHTBOX_CLASS}-hint[hidden] {
  display: none;
}

.${LIGHTBOX_CLASS}-prev {
  left: 18px;
}

.${LIGHTBOX_CLASS}-next {
  right: 18px;
}

.${LIGHTBOX_CLASS}-footer {
  flex-shrink: 0;
  height: 36px;
  padding: 0 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  background: var(--rgu-lightbox-footer-bg);
  border-top: 1px solid var(--rgu-lightbox-border);
  color: var(--rgu-lightbox-subtle);
  font-size: 11.5px;
}

.${LIGHTBOX_CLASS}-hint {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.${LIGHTBOX_CLASS}-kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 18px;
  padding: 0 5px;
  border-radius: 4px;
  background: var(--rgu-lightbox-btn-bg);
  border: 1px solid var(--rgu-lightbox-btn-border);
  color: var(--rgu-lightbox-muted);
  font-family: inherit;
  font-size: 10.5px;
  font-weight: 500;
  box-shadow: none;
}

@media (prefers-reduced-motion: reduce) {
  .${LIGHTBOX_CLASS},
  .${LIGHTBOX_CLASS}-image,
  .${LIGHTBOX_CLASS}-button,
  .${LIGHTBOX_CLASS}-nav {
    transition: none;
  }
}

@media (max-width: 640px) {
  .${LIGHTBOX_CLASS}-stage {
    padding: 16px 56px;
  }

  .${LIGHTBOX_CLASS}-open-label {
    display: none;
  }
}
`;

// src/features/image-lightbox/index.ts
	const PR_OR_ISSUE_PATH_PATTERN = /^\/[^/]+\/[^/]+\/(?:(?:pull|issues)\/\d+(?:\/.*)?|issues\/new)$/;
	function isImageLightboxPage(url) {
		return PR_OR_ISSUE_PATH_PATTERN.test(url.pathname);
	}
	const imageLightboxFeature = defineFeature({
		id: "image-lightbox",
		name: "Image Lightbox",
		description: "Click images in PRs and Issues to view in a keyboard-accessible lightbox with smart breadcrumb titles.",
		optionKey: "rgu_feature_image_lightbox",
		match: isImageLightboxPage,
		setup() {
			const removeStyle = injectStyle(LIGHTBOX_STYLE_ID, IMAGE_LIGHTBOX_CSS);
			document.documentElement.classList.add(LIGHTBOX_ACTIVE_CLASS);
			document.addEventListener("click", handleImageClick, { capture: true });
			return () => {
				document.removeEventListener("click", handleImageClick, { capture: true });
				document.documentElement.classList.remove(LIGHTBOX_ACTIVE_CLASS);
				closeLightbox();
				removeStyle();
			};
		}
	});

// src/features/last-read/constants.ts
	const LAST_READ_NAME = "Refined GitHub Last Read";
	const LAST_READ_STORAGE_KEY = "refined-github-last-read";
	const LAST_READ_ANCHOR_CLASS = "refined-github-last-read-anchor";
	const LAST_READ_AUTO_SCROLL_OPTION = "last-read-auto-scroll";
	const LAST_READ_PATH_PATTERN = /\/(pull|issues|discussions)\/(\d+)$/;

// src/features/last-read/storage.ts
	function matchLastReadPath(pathname) {
		return LAST_READ_PATH_PATTERN.test(pathname) ? pathname : void 0;
	}
	function getStoredAnchorsFor(pathname) {
		const key = `${LAST_READ_STORAGE_KEY}:${pathname}`;
		try {
			const stored = globalThis.localStorage.getItem(key);
			if (!stored) return [];
			const parsed = JSON.parse(stored);
			return Array.isArray(parsed) ? parsed : [];
		} catch {
			return [];
		}
	}
	function setStoredAnchorsFor(pathname, records) {
		const key = `${LAST_READ_STORAGE_KEY}:${pathname}`;
		globalThis.localStorage.setItem(key, JSON.stringify(records));
	}
	function getSessionId() {
		const key = `${LAST_READ_STORAGE_KEY}:session-id`;
		let sessionId = globalThis.sessionStorage.getItem(key);
		if (!sessionId) {
			sessionId = (/* @__PURE__ */ new Date()).toISOString();
			globalThis.sessionStorage.setItem(key, sessionId);
		}
		return sessionId;
	}

// src/features/last-read/index.ts
	function queryLatestTimelineAnchor() {
		const legacyLast = [...document.querySelectorAll(".js-timeline-item")].at(-1);
		if (legacyLast) return legacyLast.getAttribute("data-gid") ?? void 0;
		const newLast = [...document.querySelectorAll("[data-timeline-event-id]")].at(-1);
		if (newLast) return newLast.getAttribute("data-timeline-event-id") ?? void 0;
	}
	function createDividerLine() {
		const line = document.createElement("div");
		Object.assign(line.style, {
			height: "1px",
			width: "100%",
			backgroundColor: "var(--display-orange-borderColor-emphasis)",
			margin: "auto"
		});
		return line;
	}
	function createRelativeTimeTag(time) {
		const tag = document.createElement("relative-time");
		tag.setAttribute("datetime", new Date(time).toISOString());
		return tag;
	}
	function findTimelineElement(anchorId) {
		const escaped = typeof CSS !== "undefined" && typeof CSS.escape === "function" ? CSS.escape(anchorId) : anchorId.replaceAll("\"", "\\\"");
		return document.querySelector(`.js-timeline-item[data-gid="${escaped}"]`) ?? document.querySelector(`[data-timeline-event-id="${escaped}"]`);
	}
	function insertAfterAnchor(record, autoScroll) {
		document.querySelectorAll(`.${LAST_READ_ANCHOR_CLASS}`).forEach((el) => el.remove());
		const timeline = findTimelineElement(record.anchor);
		if (!timeline) {
			console.warn(`[${LAST_READ_NAME}] Failed to find timeline item with ID ${record.anchor}`);
			return;
		}
		const anchor = document.createElement("div");
		anchor.className = LAST_READ_ANCHOR_CLASS;
		Object.assign(anchor.style, {
			padding: "8px",
			color: "var(--display-orange-fgColor)",
			borderRadius: "6px",
			margin: "8px 0",
			display: "grid",
			gap: "0.25rem",
			gridTemplateColumns: "1fr auto auto 1fr"
		});
		anchor.append(createDividerLine(), document.createTextNode("Last read until here"), createRelativeTimeTag(record.time), createDividerLine());
		timeline.after(anchor);
		if (autoScroll && typeof anchor.scrollIntoView === "function") anchor.scrollIntoView({
			behavior: "smooth",
			block: "center"
		});
		return anchor;
	}
	let lastProcessedPath;
	let lastDisplayedRecord;
	function getAutoScrollOption() {
		return useOption(LAST_READ_AUTO_SCROLL_OPTION, "Auto scroll to last read position", true);
	}
	const lastReadFeature = defineFeature({
		id: "last-read",
		name: "Last Read Indicator",
		description: "Shows the last read position on GitHub issues, pull requests, and discussions.",
		optionKey: "rgu_feature_last_read",
		match: (url) => Boolean(matchLastReadPath(url.pathname)),
		registerOptions() {
			getAutoScrollOption();
		},
		setup({ url, previousUrl }) {
			const autoScrollOption = getAutoScrollOption();
			const pathname = matchLastReadPath(url.pathname);
			if (!pathname) return;
			const latest = queryLatestTimelineAnchor();
			if (!latest) return;
			const isSamePath = previousUrl?.pathname === pathname && pathname === lastProcessedPath;
			const stored = getStoredAnchorsFor(pathname);
			const displayRecord = isSamePath ? lastDisplayedRecord : stored[0];
			if (!isSamePath) {
				lastProcessedPath = pathname;
				lastDisplayedRecord = displayRecord;
				console.log(`[${LAST_READ_NAME}] Report`, {
					url: pathname,
					last: displayRecord,
					latest
				});
				if (latest !== displayRecord?.anchor) {
					stored.unshift({
						anchor: latest,
						time: Date.now(),
						session: getSessionId()
					});
					setStoredAnchorsFor(pathname, stored);
				}
			}
			if (displayRecord && !document.querySelector(`.${"refined-github-last-read-anchor"}`)) insertAfterAnchor(displayRecord, autoScrollOption.value && !isSamePath);
			return () => {
				document.querySelectorAll(`.${LAST_READ_ANCHOR_CLASS}`).forEach((el) => el.remove());
			};
		}
	});

// src/features/notifications/constants.ts
	const NOTIFICATIONS_NAME = "Refined GitHub Notifications";
	const NOTIFICATIONS_STYLE_ID = "notifications";
	const NOTIFICATIONS_STORAGE_KEY = "refined-github-notifications";
	const NOTIFICATIONS_DETAILS_CACHE_KEY = "refined-github-notifications:details-cache";
	const NOTIFICATIONS_CHANNEL_NAME = "refined-github-notifications";
	const GITHUB_TOKEN_STORAGE_KEY = "github_token";
	const DETAILS_CACHE_TIMEOUT = 216e5;
	const STALE_NOTIFICATION_TIMEOUT = 1728e5;
	const REACTIONS_MAP = {
		"+1": "👍",
		"-1": "👎",
		"laugh": "😄",
		"hooray": "🎉",
		"confused": "😕",
		"heart": "❤️",
		"rocket": "🚀",
		"eyes": "👀"
	};
	const OPTION_AUTO_MARK_DONE = "rgn_auto_mark_done";
	const OPTION_HIDE_CHECKBOX = "rgn_hide_checkbox";
	const OPTION_HIDE_ISSUE_NUMBER = "rgn_hide_issue_number";
	const OPTION_HIDE_EMPTY_INBOX_IMAGE = "rgn_hide_empty_inbox_image";
	const OPTION_ENHANCE_NOTIFICATION_SHELF = "rgn_enhance_notification_shelf";
	const OPTION_SHOW_DETAILS = "rgn_show_details";
	const OPTION_SHOW_REACTIONS = "rgn_show_reactions";

// src/features/notifications/rules.ts
	function isNotificationPage(url) {
		return url.origin === "https://github.com" && (url.pathname === "/notifications" || url.pathname.startsWith("/notifications/"));
	}
	function isArchivePage(url) {
		return url.pathname === "/notifications/beta/archive";
	}
	function isInboxView(search) {
		const query = new URLSearchParams(search).get("query");
		if (!query) return true;
		const conditions = query.split(" ");
		return ["is:done", "is:saved"].every((condition) => !conditions.includes(condition));
	}
	function stripUrlFragmentAndQuery(url) {
		return url.replace(/[#?].*$/, "");
	}
	function getExternalLinkTarget(href) {
		if (!href || href.startsWith("https://github.com/notifications")) return void 0;
		return href.replace("https://github.com", "").replace(/[\\/?#-]/g, "_");
	}
	function isBotAppHref(href) {
		return href.startsWith("/apps/") || href.startsWith("https://github.com/apps/");
	}
	function toGitHubApiUrl(urlBare) {
		const apiUrl = urlBare.replace("https://github.com", "https://api.github.com/repos").replace("/pull/", "/pulls/");
		if (!apiUrl.includes("/issues/") && !apiUrl.includes("/pulls/")) return void 0;
		return apiUrl;
	}
	function getReasonMarkedDone(item, now = Date.now()) {
		if (item.isClosed && (item.read || item.type === "subscribed")) return "Closed / merged";
		if (/(?:chore|build)\((?:deps|deps-dev)\): (?:update|bump)/.test(item.title)) return "Renovate bot | Dependabot";
		if (/\/pull\/\d+\/files\//.test(item.url)) return "New commit pushed to PR";
		if (item.type === "ci activity" && /workflow run cancell?ed/.test(item.title)) return "GH PR Audit Action workflow run cancelled, probably due to another run taking precedence";
		if (item.timestamp && (item.type === "review requested" || item.type === "ci activity") && now - item.timestamp > 1728e5) return `Stale ${item.type} (older than 2 days)`;
	}
	function getReactionBadges(reactions) {
		if (!reactions) return [];
		const badges = [];
		for (const [key, value] of Object.entries(reactions)) {
			if (key === "total_count") continue;
			const count = Number(value);
			const emoji = REACTIONS_MAP[key];
			if (emoji && count >= 3) badges.push({
				emoji,
				count
			});
		}
		return badges;
	}
	function purgeExpiredDetailsCache(cache, now = Date.now()) {
		for (const [key, value] of Object.entries(cache)) if (now - value.lastUpdated > 216e5) delete cache[key];
	}

// src/features/notifications/details.ts
	function readDetailsCache() {
		try {
			const raw = globalThis.localStorage.getItem(NOTIFICATIONS_DETAILS_CACHE_KEY);
			const parsed = raw ? JSON.parse(raw) : {};
			purgeExpiredDetailsCache(parsed);
			return parsed;
		} catch {
			return {};
		}
	}
	function writeDetailsCache(cache) {
		globalThis.localStorage.setItem(NOTIFICATIONS_DETAILS_CACHE_KEY, JSON.stringify(cache));
	}
	function createApiHeaders() {
		const token = globalThis.localStorage.getItem("github_token") || "";
		const headers = { "Content-Type": "application/vnd.github+json" };
		if (token) headers.Authorization = `Bearer ${token}`;
		return headers;
	}
	async function fetchDetail(item, detailsCache) {
		if (detailsCache[item.urlBare]?.subject) return detailsCache[item.urlBare].subject;
		const apiUrl = toGitHubApiUrl(item.urlBare);
		if (!apiUrl) return void 0;
		console.log(`[${NOTIFICATIONS_NAME}]`, "Fetching issue details", item);
		try {
			const data = await (await fetch(apiUrl, { headers: createApiHeaders() })).json();
			detailsCache[item.urlBare] = {
				url: item.urlBare,
				lastUpdated: Date.now(),
				subject: data
			};
			writeDetailsCache(detailsCache);
			return data;
		} catch (error) {
			console.error(`[${NOTIFICATIONS_NAME}]`, `Failed to fetch issue details of ${item.urlBare}`, error);
			return;
		}
	}
	async function renderBody(item, subject, detailsCache) {
		if (!subject.body) return void 0;
		if (detailsCache[item.urlBare]?.bodyHtml) return detailsCache[item.urlBare].bodyHtml;
		const repoName = subject.repository?.full_name || item.urlBare.split("/").slice(3, 5).join("/");
		const bodyHtml = await fetch("https://api.github.com/markdown", {
			method: "POST",
			body: JSON.stringify({
				text: subject.body,
				mode: "gfm",
				context: repoName
			}),
			headers: createApiHeaders()
		}).then((r) => r.text());
		if (detailsCache[item.urlBare]) {
			detailsCache[item.urlBare].bodyHtml = bodyHtml;
			writeDetailsCache(detailsCache);
		}
		return bodyHtml;
	}
	function registerReactions(item, subject) {
		const badges = getReactionBadges(subject.reactions);
		if (badges.length === 0) return;
		const avatarStack = item.el.querySelector(".AvatarStack");
		if (!avatarStack?.parentElement) return;
		const reactionsEl = document.createElement("div");
		reactionsEl.classList.add("Label", "color-fg-muted");
		Object.assign(reactionsEl.style, {
			display: "flex",
			gap: "0.4em",
			alignItems: "center",
			marginRight: "-1.5em"
		});
		reactionsEl.append(...badges.map((badge) => {
			const span = document.createElement("span");
			span.textContent = `${badge.emoji} ${badge.count}`;
			return span;
		}));
		avatarStack.parentElement.insertBefore(reactionsEl, avatarStack.nextElementSibling);
	}
	function createPopupController(detailsCache) {
		let currentPopup;
		let currentItem;
		const cleanups = [];
		function removeCurrent() {
			if (currentPopup?.parentElement === document.body) currentPopup.remove();
			currentPopup = void 0;
		}
		function registerPopup(item, subject) {
			if (!subject.body) return;
			const titleNode = item.el.querySelector(".markdown-title");
			if (!titleNode) return;
			const titleEl = titleNode;
			let initPromise;
			async function initPopup() {
				const bodyHtml = await renderBody(item, subject, detailsCache);
				const container = document.createElement("div");
				container.className = "Popover js-hovercard-content position-absolute";
				const bodyBoxEl = document.createElement("div");
				bodyBoxEl.className = "Popover-message Popover-message--large Box color-shadow-large Popover-message--top-right";
				bodyBoxEl.setAttribute("style", "overflow: auto; width: 800px; max-height: 500px;");
				const contentEl = document.createElement("div");
				contentEl.className = "comment-body markdown-body js-comment-body";
				contentEl.innerHTML = bodyHtml ?? "";
				contentEl.setAttribute("style", "padding: 1rem 1rem; transform-origin: left top;");
				if (subject.user) {
					const userAvatar = document.createElement("a");
					userAvatar.className = "author text-bold Link--primary";
					Object.assign(userAvatar.style, {
						display: "flex",
						alignItems: "center",
						gap: "0.4em"
					});
					if (subject.user.html_url) userAvatar.href = subject.user.html_url;
					const img = document.createElement("img");
					img.alt = `@${subject.user.login ?? ""}`;
					img.className = "avatar avatar-user";
					img.height = 18;
					img.width = 18;
					if (subject.user.avatar_url) img.src = subject.user.avatar_url;
					const loginSpan = document.createElement("span");
					loginSpan.textContent = subject.user.login ?? "";
					userAvatar.append(img, loginSpan);
					const time = document.createElement("relative-time");
					if (subject.created_at) time.setAttribute("datetime", subject.created_at);
					time.className = "color-fg-muted";
					time.style.marginLeft = "0.4em";
					const p = document.createElement("p");
					Object.assign(p.style, {
						display: "flex",
						alignItems: "center",
						gap: "0.25em"
					});
					p.append(userAvatar, time);
					contentEl.prepend(p);
				}
				bodyBoxEl.append(contentEl);
				container.append(bodyBoxEl);
				container.addEventListener("mouseenter", () => {
					popupShow();
				});
				container.addEventListener("mouseleave", () => {
					if (currentPopup === container) removeCurrent();
				});
				return container;
			}
			async function popupShow() {
				currentItem = item;
				initPromise ??= initPopup();
				const popupEl = await initPromise;
				removeCurrent();
				const box = titleEl.getBoundingClientRect();
				popupEl.setAttribute("style", `display: block; outline: none; top: ${box.top + box.height + globalThis.scrollY + 5}px; left: ${box.left - 10}px; z-index: 100;`);
				document.body.append(popupEl);
				currentPopup = popupEl;
			}
			const onMouseEnter = () => {
				popupShow();
			};
			const onMouseLeave = () => {
				if (currentItem === item) currentItem = void 0;
				setTimeout(() => {
					if (!currentItem) removeCurrent();
				}, 500);
			};
			titleEl.addEventListener("mouseenter", onMouseEnter);
			titleEl.addEventListener("mouseleave", onMouseLeave);
			cleanups.push(() => {
				titleEl.removeEventListener("mouseenter", onMouseEnter);
				titleEl.removeEventListener("mouseleave", onMouseLeave);
			});
		}
		return {
			registerPopup,
			cleanup() {
				removeCurrent();
				currentItem = void 0;
				for (const fn of cleanups) fn();
				cleanups.length = 0;
			}
		};
	}

// src/features/notifications/shelf.ts
	function bindAutoCloseButtons(buttons, config, key, clickAndClose) {
		const onClick = async () => {
			if (config[key]) {
				await new Promise((resolve) => setTimeout(resolve, 1e3));
				await clickAndClose();
			}
		};
		for (const button of buttons) button.addEventListener("click", onClick);
		return () => {
			for (const button of buttons) button.removeEventListener("click", onClick);
		};
	}
	function createAutoCloseCheckbox(labelText, config, key, writeConfig) {
		const label = document.createElement("label");
		const input = document.createElement("input");
		label.classList.add("color-fg-muted");
		input.type = "checkbox";
		input.checked = Boolean(config[key]);
		input.addEventListener("change", () => {
			config[key] = input.checked;
			writeConfig();
		});
		label.append(input, document.createTextNode(labelText));
		Object.assign(label.style, {
			display: "flex",
			alignItems: "center",
			justifyContent: "end",
			gap: "5px",
			userSelect: "none",
			fontWeight: "400"
		});
		return label;
	}
	function enhanceNotificationShelf(config, writeConfig) {
		const cleanups = [];
		function inject() {
			const shelf = document.querySelector(".js-notification-shelf");
			if (!shelf) return false;
			const doneButton = shelf.querySelector("button[aria-label=\"Done\"]");
			if (!doneButton) return false;
			const clickAndClose = async () => {
				doneButton.click();
				await Promise.race([new Promise((resolve) => {
					const observer = new MutationObserver(() => {
						resolve();
						observer.disconnect();
					});
					observer.observe(shelf, {
						childList: true,
						subtree: true,
						attributes: true
					});
				}), new Promise((resolve) => setTimeout(resolve, 1e3))]);
				globalThis.close();
			};
			const onKeyDown = (event) => {
				if (isLightboxOpen()) return;
				if (event.altKey && event.key === "x") {
					event.preventDefault();
					clickAndClose();
				}
			};
			const fab = doneButton.cloneNode(true);
			fab.classList.remove("btn-sm");
			fab.classList.add("btn-hover-primary");
			fab.addEventListener("click", () => {
				clickAndClose();
			});
			Object.assign(fab.style, {
				position: "fixed",
				right: "25px",
				bottom: "25px",
				zIndex: "999",
				aspectRatio: "1/1",
				borderRadius: "50%"
			});
			const commentActions = document.querySelector("#partial-new-comment-form-actions");
			if (commentActions?.parentElement) {
				const key = "markDoneAfterComment";
				const label = createAutoCloseCheckbox(" Mark done and close after comment", config, key, writeConfig);
				const wrapper = document.createElement("div");
				wrapper.style.paddingBottom = "5px";
				wrapper.append(label);
				commentActions.parentElement.prepend(wrapper);
				const unbindButtons = bindAutoCloseButtons([commentActions.querySelector("button.btn-primary[type=\"submit\"]"), commentActions.querySelector("[name=\"comment_and_close\"]")].filter((el) => el !== null), config, key, clickAndClose);
				cleanups.push(() => {
					wrapper.remove();
					unbindButtons();
				});
			}
			const mergeMessage = document.querySelector(".merge-message");
			if (mergeMessage) {
				const key = "markDoneAfterMerge";
				const label = createAutoCloseCheckbox(" Mark done and close after merge", config, key, writeConfig);
				mergeMessage.prepend(label);
				const unbindButtons = bindAutoCloseButtons([...mergeMessage.querySelectorAll(".js-auto-merge-box button")], config, key, clickAndClose);
				cleanups.push(() => {
					label.remove();
					unbindButtons();
				});
			}
			document.body.append(fab);
			document.addEventListener("keydown", onKeyDown);
			cleanups.push(() => {
				fab.remove();
				document.removeEventListener("keydown", onKeyDown);
			});
			return true;
		}
		if (!inject()) {
			const turboBody = document.querySelector("[data-turbo-body]");
			if (turboBody) {
				const observer = new MutationObserver((mutationList) => {
					if (mutationList.some((mutation) => mutation.type === "childList" && [...mutation.addedNodes].some((node) => node instanceof HTMLElement && node.classList.contains("js-notification-shelf")))) {
						inject();
						observer.disconnect();
					}
				});
				observer.observe(turboBody, { childList: true });
				cleanups.push(() => observer.disconnect());
			}
		}
		return () => {
			for (const fn of cleanups) fn();
			cleanups.length = 0;
		};
	}

// src/features/notifications/styles.ts
	function buildNotificationsCss(options) {
		return [
			`
/* Hide blue dot on notification icon */
.mail-status.unread {
  display: none !important;
}
/* Hide blue dot on notification with the new navigation */
.AppHeader .AppHeader-button.AppHeader-button--hasIndicator::before {
  display: none !important;
}
[class*="styles-module__notificationIndicator"]::before {
  display: none !important;
}
/* Limit notification container width on large screen for better readability */
.notifications-v2 .js-check-all-container {
  max-width: 1000px;
  margin: 0 auto;
}
/* Hide sidebar earlier, override the breakpoints */
@media (min-width: 768px) {
  .js-notifications-container {
    flex-direction: column !important;
  }
  .js-notifications-container > .d-none.d-md-flex {
    display: none !important;
  }
  .js-notifications-container > .col-md-9 {
    width: 100% !important;
  }
}
@media (min-width: 1268px) {
  .js-notifications-container {
    flex-direction: row !important;
  }
  .js-notifications-container > .d-none.d-md-flex {
    display: flex !important;
  }
}
`,
			options.hideCheckbox && `
/* Hide check box on notification list */
.notifications-list-item > *:first-child label {
  opacity: 0 !important;
  width: 0 !important;
  margin-right: -10px !important;
}`,
			options.enhanceNotificationShelf && `
/* Hide the notification shelf and add a FAB */
.js-notification-shelf {
  display: none !important;
}
.btn-hover-primary {
  transform: scale(1.2);
  transition: all .3s ease-in-out;
}
.btn-hover-primary:hover {
  color: var(--color-btn-primary-text);
  background-color: var(--color-btn-primary-bg);
  border-color: var(--color-btn-primary-border);
  box-shadow: var(--color-btn-primary-shadow), var(--color-btn-primary-inset-shadow);
}`,
			options.hideEmptyInboxImage && `
/* Hide the image on zero-inbox */
.js-notifications-blankslate picture {
  display: none !important;
}`
		].filter(Boolean).join("\n");
	}

// src/features/notifications/index.ts
	function readConfig() {
		try {
			const raw = globalThis.localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
			return raw ? JSON.parse(raw) : {};
		} catch {
			return {};
		}
	}
	function writeConfig(config) {
		globalThis.localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(config));
	}
	function detectStatus(el) {
		if (el.querySelector(".color-fg-open")) return "open";
		if (el.querySelector(".color-fg-done")) return "done";
		if (el.querySelector(".color-fg-closed")) return "closed";
		if (el.querySelector(".color-fg-muted")) return "muted";
		return "unknown";
	}
	function colorizeNotificationType(el, notificationType) {
		if (notificationType === "mention") el.classList.add("color-fg-open");
		else if (notificationType === "author") el.style.color = "var(--color-scale-green-5)";
		else if (notificationType === "ci activity") el.classList.add("color-fg-muted");
		else if (notificationType === "commented") el.style.color = "var(--color-scale-blue-4)";
		else if (notificationType === "subscribed") el.remove();
		else if (notificationType === "state change") el.classList.add("color-fg-muted");
		else if (notificationType === "review requested") el.classList.add("color-fg-done");
	}
	function externalizeLinks() {
		for (const anchor of document.querySelectorAll("a")) {
			const target = getExternalLinkTarget(anchor.href);
			if (target) anchor.target = target;
		}
	}
	function removeBotAvatars() {
		for (const avatar of document.querySelectorAll(".AvatarStack-body > a")) {
			const rawHref = avatar.getAttribute("href") || avatar.href;
			if (isBotAppHref(rawHref) || isBotAppHref(avatar.href)) avatar.remove();
		}
	}
	function hasNewNotifications() {
		return Boolean(document.querySelector(".js-updatable-content a[href=\"/notifications?query=\"]"));
	}
	function refreshNotifications() {
		if (!isNotificationPage(new URL(globalThis.location.href))) return;
		const button = document.querySelector(".filter-list a[href=\"/notifications\"]");
		if (button) button.click();
		else globalThis.location.reload();
	}
	function autoMarkDone(items) {
		console.info(`[${NOTIFICATIONS_NAME}] ${items.length} notifications found`);
		console.table(items);
		let count = 0;
		const done = [];
		for (const item of items) {
			if (item.starred) continue;
			const reason = getReasonMarkedDone(item);
			if (!reason) continue;
			count++;
			item.markDone();
			done.push({
				title: item.title,
				reason,
				url: item.url
			});
		}
		if (done.length > 0) {
			console.log(`[${NOTIFICATIONS_NAME}]`, `${count} notifications marked done`);
			console.table(done);
		}
		if (count >= 5) setTimeout(refreshNotifications, 200);
	}
	function getNotificationOptions() {
		return {
			autoMarkDone: useOption(OPTION_AUTO_MARK_DONE, "Auto mark done", true),
			hideCheckbox: useOption(OPTION_HIDE_CHECKBOX, "Hide checkbox", true),
			hideIssueNumber: useOption(OPTION_HIDE_ISSUE_NUMBER, "Hide issue number", true),
			hideEmptyInboxImage: useOption(OPTION_HIDE_EMPTY_INBOX_IMAGE, "Hide empty inbox image", true),
			enhanceShelf: useOption(OPTION_ENHANCE_NOTIFICATION_SHELF, "Enhance notification shelf", true),
			showDetails: useOption(OPTION_SHOW_DETAILS, "Detail Preview", false),
			showReactions: useOption(OPTION_SHOW_REACTIONS, "Reactions Preview", false)
		};
	}
	function enhanceNotificationRow(el, options, detailsCache, popupController) {
		const linkEl = el.querySelector("a.notification-list-item-link");
		const notificationTypeEl = el.querySelector(".AvatarStack")?.nextElementSibling;
		const titleEl = el.querySelector(".markdown-title");
		if (!linkEl || !notificationTypeEl || !titleEl) return void 0;
		const itemUrl = linkEl.href;
		const status = detectStatus(el);
		const notificationType = (notificationTypeEl.textContent ?? "").trim();
		const datetime = el.querySelector("relative-time")?.getAttribute("datetime");
		const timestamp = datetime ? new Date(datetime).getTime() : void 0;
		const item = {
			title: (titleEl.textContent ?? "").trim(),
			el,
			url: itemUrl,
			urlBare: stripUrlFragmentAndQuery(itemUrl),
			read: el.classList.contains("notification-read"),
			starred: el.classList.contains("notification-starred"),
			type: notificationType,
			status,
			isClosed: [
				"closed",
				"done",
				"muted"
			].includes(status),
			timestamp,
			markDone: () => {
				console.log(`[${NOTIFICATIONS_NAME}]`, "Mark notifications done", item);
				(el.querySelector("button[type=submit] .octicon-check")?.closest("button[type=submit]"))?.click();
			}
		};
		if (!el.classList.contains("enhanced-notification")) {
			colorizeNotificationType(notificationTypeEl, notificationType);
			[...el.querySelectorAll(".d-md-flex")].find((node) => (node.textContent ?? "").trim().startsWith("+"))?.remove();
			if (options.hideIssueNumber.value) {
				const issueNo = linkEl.children[1]?.children?.[0]?.querySelector(".color-fg-muted");
				if (issueNo && (issueNo.textContent ?? "").trim().startsWith("#")) issueNo.remove();
			}
			if (options.showDetails.value || options.showReactions.value) fetchDetail(item, detailsCache).then((subject) => {
				if (!subject) return;
				if (options.showReactions.value) registerReactions(item, subject);
				if (options.showDetails.value) popupController.registerPopup(item, subject);
			});
		}
		el.classList.add("enhanced-notification");
		return item;
	}
	let broadcastChannel;
	let broadcastInitTime = 0;
	function ensureBroadcastChannel() {
		if (typeof BroadcastChannel === "undefined") return void 0;
		if (!broadcastChannel) {
			broadcastInitTime = Date.now();
			broadcastChannel = new BroadcastChannel(NOTIFICATIONS_CHANNEL_NAME);
			broadcastChannel.onmessage = ({ data }) => {
				if (!isNotificationPage(new URL(globalThis.location.href))) return;
				console.log(`[${NOTIFICATIONS_NAME}]`, "Received message", data);
				if (data?.type === "check-dedupe" && data.time > broadcastInitTime) {
					globalThis.close();
					globalThis.location.href = "https://close-me.netlify.app";
				}
			};
		}
		return broadcastChannel;
	}
	function setupNotificationsInbox(url, options) {
		const cleanups = [];
		const detailsCache = readDetailsCache();
		const popupController = createPopupController(detailsCache);
		cleanups.push(popupController.cleanup);
		ensureBroadcastChannel()?.postMessage({
			type: "check-dedupe",
			time: broadcastInitTime,
			url: url.href
		});
		const onVisibilityChange = () => {
			if (document.visibilityState === "visible") refreshNotifications();
		};
		document.addEventListener("visibilitychange", onVisibilityChange);
		cleanups.push(() => document.removeEventListener("visibilitychange", onVisibilityChange));
		const checkAllContainer = document.querySelector(".js-check-all-container")?.children[0];
		if (checkAllContainer) {
			const observer = new MutationObserver(() => {
				if (hasNewNotifications()) refreshNotifications();
			});
			observer.observe(checkAllContainer, {
				childList: true,
				subtree: true
			});
			cleanups.push(() => observer.disconnect());
		}
		const items = [];
		for (const el of document.querySelectorAll(".notifications-list-item")) {
			const item = enhanceNotificationRow(el, options, detailsCache, popupController);
			if (item) items.push(item);
		}
		externalizeLinks();
		removeBotAvatars();
		if (isInboxView(url.search) && options.autoMarkDone.value) autoMarkDone(items);
		return () => {
			for (const fn of cleanups) fn();
		};
	}
	const notificationsFeature = defineFeature({
		id: "notifications",
		name: "Refined Notifications",
		description: "Enhances the GitHub Notifications page with auto-mark-done rules, deduplication, previews, and a quick Done FAB.",
		optionKey: "rgu_feature_notifications",
		match: () => true,
		registerOptions() {
			getNotificationOptions();
		},
		setup({ url }) {
			const options = getNotificationOptions();
			if (isArchivePage(url)) {
				globalThis.location.pathname = "/notifications";
				return;
			}
			const cleanups = [injectStyle(NOTIFICATIONS_STYLE_ID, buildNotificationsCss({
				hideCheckbox: options.hideCheckbox.value,
				enhanceNotificationShelf: options.enhanceShelf.value,
				hideEmptyInboxImage: options.hideEmptyInboxImage.value
			}))];
			if (isNotificationPage(url)) cleanups.push(setupNotificationsInbox(url, options));
			else if (options.enhanceShelf.value) {
				const config = readConfig();
				cleanups.push(enhanceNotificationShelf(config, () => writeConfig(config)));
			}
			return () => {
				for (const fn of cleanups) fn();
			};
		}
	});

// src/index.ts
	createFeatureManager([
		imageLightboxFeature,
		notificationsFeature,
		lastReadFeature
	]).start();

})();