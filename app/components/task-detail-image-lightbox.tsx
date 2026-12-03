"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  LuChevronLeft,
  LuChevronRight,
  LuCrop,
  LuPause,
  LuPlay,
  LuScanText,
  LuType,
  LuX,
} from "react-icons/lu";

import {
  getLightboxExpandTransform,
  prefersReducedImageLightboxMotion,
  TASK_DETAIL_IMAGE_LIGHTBOX_EXPAND_EASING,
  TASK_DETAIL_IMAGE_LIGHTBOX_EXPAND_MS,
  type LightboxOriginRect,
} from "./task-detail-image-lightbox-transition";

type TaskDetailImageLightboxProps = {
  src: string;
  alt: string;
  onClose: () => void;
  onCrop?: () => void;
  onAnnotate?: () => void;
  onExtractText?: () => void;
  imageIndex?: number;
  imageCount?: number;
  hasPrevious?: boolean;
  hasNext?: boolean;
  onPrevious?: () => void;
  onNext?: () => void;
  taskTitle?: string | null;
  /** Editor thumbnail rect when the preview opened (shared-element expand). */
  originRect?: LightboxOriginRect | null;
  /** Re-measure thumbnail on close (e.g. after scroll). */
  getOriginRect?: () => LightboxOriginRect | null;
  gifPlayback?: {
    paused: boolean;
    onToggle: () => void;
  };
};

/** Above calendar task modal (`z-[10050]`) and detail date menus (`z-[10060]`). */
const TASK_DETAIL_IMAGE_LIGHTBOX_Z_CLASS = "z-[10070]";

/** Delay after the preview image loads before the top-right controls fade in. */
const CONTROLS_REVEAL_DELAY_MS = 175;

/** Min preview frame height: at least 500px or 70vh, whichever is larger. */
const LIGHTBOX_IMAGE_MIN_HEIGHT_CLASS = "min-h-[max(500px,70vh)]";

/** Max preview height (92% of the viewport); the frame hugs the image so controls stay on it. */
const LIGHTBOX_IMAGE_MAX_HEIGHT_CLASS = "max-h-[92vh]";

const LIGHTBOX_CONTROL_BUTTON_CLASS =
  "task-detail-image-control-surface flex size-[calc(1.75rem-1.5px)] cursor-pointer items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:cursor-not-allowed disabled:opacity-35";

const LIGHTBOX_IMAGE_CONTROL_TOOLTIP_CLASS =
  "add-task-date-tooltip app-hover-tooltip app-hover-tooltip-above-center pointer-events-none absolute bottom-[calc(100%+8px)] z-[10080] whitespace-nowrap px-3 py-1.5 text-[11.5px] font-medium";

type LightboxImageControlButtonProps = {
  label: string;
  tooltipId: string;
  children: ReactNode;
} & Omit<ComponentProps<"button">, "children">;

function LightboxImageControlButton({
  label,
  tooltipId,
  children,
  className,
  ...buttonProps
}: LightboxImageControlButtonProps) {
  return (
    <div className="group/lightbox-control relative">
      <button
        type="button"
        aria-describedby={tooltipId}
        className={[LIGHTBOX_CONTROL_BUTTON_CLASS, className]
          .filter(Boolean)
          .join(" ")}
        {...buttonProps}
      >
        {children}
      </button>
      <span id={tooltipId} role="tooltip" className={LIGHTBOX_IMAGE_CONTROL_TOOLTIP_CLASS}>
        {label}
      </span>
    </div>
  );
}

const LIGHTBOX_GALLERY_NAV_BUTTON_CLASS =
  "flex size-10 cursor-pointer items-center justify-center rounded-full border-0 bg-[#88888f]/75 text-white shadow-[0_8px_24px_rgba(0,0,0,0.1)] backdrop-blur-[4px] transition-[background-color,color] hover:bg-[#88888f]/88 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:cursor-not-allowed disabled:bg-[#6d6d72]/25 disabled:text-white/50 disabled:shadow-none disabled:backdrop-blur-[4px]";

export function TaskDetailImageLightbox({
  src,
  alt,
  onClose,
  onCrop,
  onAnnotate,
  onExtractText,
  imageIndex = 0,
  imageCount = 1,
  hasPrevious = false,
  hasNext = false,
  onPrevious,
  onNext,
  taskTitle,
  originRect = null,
  getOriginRect,
  gifPlayback,
}: TaskDetailImageLightboxProps) {
  const imageRef = useRef<HTMLImageElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const closingRef = useRef(false);
  const expandPlayedRef = useRef(false);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [revealedSrc, setRevealedSrc] = useState<string | null>(null);
  const [useSharedTransition, setUseSharedTransition] = useState(
    Boolean(originRect) && !prefersReducedImageLightboxMotion(),
  );
  const [backdropVisible, setBackdropVisible] = useState(true);
  const controlsVisible = revealedSrc === src && backdropVisible;

  const revealControls = useCallback(
    (delayMs: number) => {
      const timer = window.setTimeout(() => {
        setRevealedSrc(src);
      }, delayMs);
      return () => window.clearTimeout(timer);
    },
    [src],
  );

  // Image may already be cached/complete before React attaches onLoad.
  useEffect(() => {
    const image = imageRef.current;
    if (image?.complete && image.naturalWidth > 0) {
      setLoadedSrc(src);
    }
  }, [src]);

  useEffect(() => {
    setLoadedSrc(null);
    setRevealedSrc(null);
    expandPlayedRef.current = false;
    closingRef.current = false;
    setBackdropVisible(true);
    setUseSharedTransition(
      Boolean(originRect) && !prefersReducedImageLightboxMotion(),
    );
  }, [originRect, src]);

  useLayoutEffect(() => {
    if (
      !useSharedTransition ||
      !originRect ||
      loadedSrc !== src ||
      expandPlayedRef.current
    ) {
      return;
    }

    const image = imageRef.current;
    if (!image) return;

    const target = image.getBoundingClientRect();
    const fromTransform = getLightboxExpandTransform(originRect, target);
    if (fromTransform === "none") {
      setUseSharedTransition(false);
      return;
    }

    expandPlayedRef.current = true;
    image.style.transform = fromTransform;
    image.style.transition = "none";
    image.style.willChange = "transform";

    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        image.style.transition = `transform ${TASK_DETAIL_IMAGE_LIGHTBOX_EXPAND_MS}ms ${TASK_DETAIL_IMAGE_LIGHTBOX_EXPAND_EASING}`;
        image.style.transform = "none";
      });
    });

    const cleanupReveal = revealControls(
      TASK_DETAIL_IMAGE_LIGHTBOX_EXPAND_MS + 40,
    );

    return () => {
      window.cancelAnimationFrame(frame);
      cleanupReveal();
    };
  }, [loadedSrc, originRect, revealControls, src, useSharedTransition]);

  // Fallback reveal when not using shared transition.
  useEffect(() => {
    if (useSharedTransition || loadedSrc !== src) return;
    return revealControls(CONTROLS_REVEAL_DELAY_MS);
  }, [loadedSrc, revealControls, src, useSharedTransition]);

  const requestClose = useCallback(() => {
    if (closingRef.current) return;

    const reducedMotion = prefersReducedImageLightboxMotion();
    const collapseOrigin = getOriginRect?.() ?? originRect;
    const image = imageRef.current;

    if (!collapseOrigin || reducedMotion || !image) {
      onClose();
      return;
    }

    closingRef.current = true;
    setRevealedSrc(null);
    setBackdropVisible(false);

    const target = image.getBoundingClientRect();
    const toTransform = getLightboxExpandTransform(collapseOrigin, target);

    image.style.transition = `transform ${TASK_DETAIL_IMAGE_LIGHTBOX_EXPAND_MS}ms ${TASK_DETAIL_IMAGE_LIGHTBOX_EXPAND_EASING}`;
    image.style.transform = toTransform;

    window.setTimeout(() => {
      onClose();
    }, TASK_DETAIL_IMAGE_LIGHTBOX_EXPAND_MS);
  }, [getOriginRect, onClose, originRect]);

  const showGalleryNav = imageCount > 1;
  const galleryTitleTrimmed = taskTitle?.trim() ?? "";
  const galleryTitle =
    galleryTitleTrimmed.length > 0
      ? galleryTitleTrimmed.charAt(0).toLocaleUpperCase() +
        galleryTitleTrimmed.slice(1)
      : "";

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        requestClose();
        return;
      }

      if (event.key === "ArrowLeft" && hasPrevious && onPrevious) {
        event.preventDefault();
        event.stopPropagation();
        onPrevious();
        return;
      }

      if (event.key === "ArrowRight" && hasNext && onNext) {
        event.preventDefault();
        event.stopPropagation();
        onNext();
      }
    }

    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [hasNext, hasPrevious, onNext, onPrevious, requestClose]);

  const ariaLabel =
    imageCount > 1
      ? `${alt || "Image preview"}, ${imageIndex + 1} of ${imageCount}`
      : alt || "Image preview";

  const imageClassName = [
    "task-detail-image-lightbox-image h-auto w-auto max-w-full cursor-auto select-none rounded-[7px] object-contain",
    LIGHTBOX_IMAGE_MIN_HEIGHT_CLASS,
    LIGHTBOX_IMAGE_MAX_HEIGHT_CLASS,
    useSharedTransition
      ? "task-detail-image-lightbox-image--shared"
      : "task-detail-image-lightbox-image--reveal",
  ].join(" ");

  return createPortal(
    <div
      ref={shellRef}
      className={`task-detail-image-lightbox fixed inset-0 ${TASK_DETAIL_IMAGE_LIGHTBOX_Z_CLASS} flex cursor-auto flex-col ${
        backdropVisible ? "" : "task-detail-image-lightbox--closing"
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={galleryTitle && showGalleryNav ? undefined : ariaLabel}
      aria-labelledby={
        showGalleryNav && galleryTitle
          ? "task-detail-image-lightbox-title"
          : undefined
      }
    >
      <div
        className="absolute inset-0 z-0 cursor-auto"
        aria-hidden="true"
        onClick={requestClose}
      />
      <div className="relative z-10 flex min-h-0 flex-1 cursor-auto flex-col pointer-events-none">
      {showGalleryNav && galleryTitle ? (
        <header className="shrink-0 px-6 pt-2 pb-2">
          <h2
            id="task-detail-image-lightbox-title"
            className="w-fit max-w-[min(92vw,48rem)] rounded-[17px] bg-[#ffffff]/15 px-[16px] py-[6px] text-[16px] font-semibold leading-snug text-zinc-700 backdrop-blur-[4px] dark:bg-zinc-900/15 dark:text-zinc-100"
            title={galleryTitle}
          >
            {galleryTitle}
          </h2>
        </header>
      ) : null}
      <div className="flex min-h-0 flex-1 items-center justify-center px-6 py-[2vh]">
        <div
          className={`task-detail-image-lightbox-frame pointer-events-auto relative flex w-fit max-w-[92vw] cursor-auto items-center justify-center overflow-visible ${LIGHTBOX_IMAGE_MIN_HEIGHT_CLASS} ${LIGHTBOX_IMAGE_MAX_HEIGHT_CLASS}`}
        >
        {showGalleryNav ? (
          <button
            type="button"
            aria-label="Previous image"
            title="Previous image"
            disabled={!hasPrevious}
            onClick={(event) => {
              event.stopPropagation();
              onPrevious?.();
            }}
            className={`absolute top-1/2 left-0 z-20 -translate-x-[calc(100%+10px)] -translate-y-1/2 ${LIGHTBOX_GALLERY_NAV_BUTTON_CLASS}`}
          >
            <LuChevronLeft className="size-6" />
          </button>
        ) : null}
        <div
          className={`absolute top-[6px] right-[6px] z-10 flex items-center justify-end gap-2 transition-opacity duration-300 ease-out ${
            controlsVisible ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
          aria-hidden={controlsVisible ? undefined : true}
        >
          {onExtractText ? (
            <LightboxImageControlButton
              tooltipId="task-detail-image-lightbox-extract-text-tooltip"
              label="Transcribe/extract Text"
              aria-label="Extract text from image"
              onClick={(event) => {
                event.stopPropagation();
                onExtractText();
              }}
            >
              <LuScanText className="size-[13px]" aria-hidden="true" />
            </LightboxImageControlButton>
          ) : null}
          {onAnnotate ? (
            <LightboxImageControlButton
              tooltipId="task-detail-image-lightbox-annotate-tooltip"
              label="Annotate"
              aria-label="Annotate image"
              onClick={(event) => {
                event.stopPropagation();
                onAnnotate();
              }}
            >
              <LuType className="size-[13px]" aria-hidden="true" />
            </LightboxImageControlButton>
          ) : null}
          {onCrop ? (
            <LightboxImageControlButton
              tooltipId="task-detail-image-lightbox-crop-tooltip"
              label="Crop"
              aria-label="Crop image"
              onClick={(event) => {
                event.stopPropagation();
                onCrop();
              }}
            >
              <LuCrop className="size-[14px]" aria-hidden="true" />
            </LightboxImageControlButton>
          ) : null}
          {gifPlayback ? (
            <LightboxImageControlButton
              tooltipId="task-detail-image-lightbox-gif-tooltip"
              label={gifPlayback.paused ? "Play GIF" : "Pause GIF"}
              aria-label={gifPlayback.paused ? "Play GIF" : "Pause GIF"}
              aria-pressed={gifPlayback.paused}
              onClick={(event) => {
                event.stopPropagation();
                gifPlayback.onToggle();
              }}
            >
              {gifPlayback.paused ? (
                <LuPlay className="size-[13px]" aria-hidden="true" />
              ) : (
                <LuPause className="size-[13px]" aria-hidden="true" />
              )}
            </LightboxImageControlButton>
          ) : null}
          <LightboxImageControlButton
            tooltipId="task-detail-image-lightbox-close-tooltip"
            label="Close"
            aria-label="Close preview"
            onClick={(event) => {
              event.stopPropagation();
              requestClose();
            }}
          >
            <LuX className="size-[14.5px]" aria-hidden="true" />
          </LightboxImageControlButton>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- user-uploaded task detail URLs */}
        <img
          ref={imageRef}
          src={src}
          alt={alt}
          onLoad={() => setLoadedSrc(src)}
          className={imageClassName}
          draggable={false}
        />
        {showGalleryNav ? (
          <button
            type="button"
            aria-label="Next image"
            title="Next image"
            disabled={!hasNext}
            onClick={(event) => {
              event.stopPropagation();
              onNext?.();
            }}
            className={`absolute top-1/2 right-0 z-20 translate-x-[calc(100%+10px)] -translate-y-1/2 ${LIGHTBOX_GALLERY_NAV_BUTTON_CLASS}`}
          >
            <LuChevronRight className="size-6" aria-hidden="true" />
          </button>
        ) : null}
        </div>
      </div>
      </div>
    </div>,
    document.body,
  );
}