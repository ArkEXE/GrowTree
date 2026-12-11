'use client';

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';

const initialView = { x: 0, y: 16, scale: 1 };
type View = typeof initialView;

function transform({ x, y, scale }: View) {
  return `translate(${x}px, ${y}px) scale(${scale}) translateX(-50%)`;
}

export function RecipeViewport({
  children,
  focusOnOpen,
  split,
}: {
  children: ReactNode;
  focusOnOpen: boolean;
  split: boolean;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const diagram = useRef<HTMLUListElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const displayedView = useRef(initialView);
  const targetView = useRef(initialView);
  const frame = useRef<number | null>(null);
  const instructions = useId();

  const moveTo = useCallback((target: View, animate: boolean) => {
    targetView.current = target;
    if (frame.current !== null) return;

    let lastTime = performance.now();
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function draw(time: number) {
      const current = displayedView.current;
      const next = targetView.current;
      const atTarget =
        Math.abs(next.x - current.x) < 0.25 &&
        Math.abs(next.y - current.y) < 0.25 &&
        Math.abs(next.scale - current.scale) < 0.00001;
      const done = reducedMotion || !animate || atTarget;
      const blend = 1 - Math.exp(-Math.max(time - lastTime, 0) / 45);
      const view = done
        ? next
        : {
            x: current.x + (next.x - current.x) * blend,
            y: current.y + (next.y - current.y) * blend,
            scale: current.scale + (next.scale - current.scale) * blend,
          };

      if (diagram.current) {
        diagram.current.style.transform = transform(view);
        diagram.current.style.setProperty('--connector-width', `${Math.max(1, 1 / view.scale)}px`);
      }
      displayedView.current = view;
      lastTime = time;
      frame.current = done ? null : requestAnimationFrame(draw);
    }
    frame.current = requestAnimationFrame(draw);
  }, []);

  const zoom = useCallback(
    (factor: number, x: number, y: number) => {
      const current = targetView.current;
      const scale = Math.max(0.001, Math.min(3, current.scale * factor));
      const ratio = scale / current.scale;
      moveTo({ scale, x: x + (current.x - x) * ratio, y: y + (current.y - y) * ratio }, true);
    },
    [moveTo],
  );

  useEffect(() => {
    const region = viewport.current;
    if (!region) return;
    function onWheel(event: WheelEvent) {
      if (!region || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      if (drag.current) return;
      const rect = region.getBoundingClientRect();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
      const delta = Math.max(-100, Math.min(100, event.deltaY * unit));
      zoom(
        Math.exp(-delta * 0.0025),
        event.clientX - rect.left - region.clientLeft - region.clientWidth / 2,
        event.clientY - rect.top - region.clientTop,
      );
    }
    region.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      region.removeEventListener('wheel', onWheel);
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, [zoom]);

  useEffect(() => {
    const region = viewport.current;
    if (!focusOnOpen || !region) return;
    region.focus({ preventScroll: true });
    region.scrollIntoView({ block: 'start' });
  }, [focusOnOpen]);

  const reset = useCallback(
    (animate: boolean) => {
      const region = viewport.current;
      const root = diagram.current?.querySelector<HTMLElement>('.recipe-target');
      const y =
        split && region && root
          ? (region.clientHeight - root.offsetHeight) / 2 - root.offsetTop
          : initialView.y;
      moveTo({ ...initialView, y }, animate);
    },
    [moveTo, split],
  );

  useEffect(() => {
    reset(false);
  }, [reset]);

  function pan(x: number, y: number) {
    const current = targetView.current;
    moveTo({ ...current, x: current.x + x, y: current.y + y }, false);
  }

  function fit() {
    const region = viewport.current;
    const tree = diagram.current;
    if (!region || !tree) return;
    const scale = Math.min(
      1,
      (region.clientWidth - 24) / tree.offsetWidth,
      (region.clientHeight - 24) / tree.offsetHeight,
    );
    moveTo({ x: 0, y: (region.clientHeight - tree.offsetHeight * scale) / 2, scale }, true);
  }

  return (
    <div className="stack">
      <div className="inline recipe-controls" role="group" aria-label="Recipe tree controls">
        <button
          className="btn"
          type="button"
          aria-label="Zoom out"
          onClick={() => zoom(0.8, 0, (viewport.current?.clientHeight ?? 0) / 2)}
        >
          −
        </button>
        <button
          className="btn"
          type="button"
          aria-label="Zoom in"
          onClick={() => zoom(1.25, 0, (viewport.current?.clientHeight ?? 0) / 2)}
        >
          +
        </button>
        <button className="btn" type="button" onClick={fit}>
          Fit tree
        </button>
        <button className="btn" type="button" onClick={() => reset(true)}>
          Reset view
        </button>
        <small id={instructions}>Wheel or +/− to zoom. Drag or use arrow keys to move.</small>
      </div>
      <div
        ref={viewport}
        className="recipe-viewport"
        data-dragging={dragging}
        role="region"
        aria-label="Recipe tree diagram"
        aria-describedby={instructions}
        tabIndex={0}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0 || (event.target as Element).closest('button')) return;
          if (frame.current !== null) cancelAnimationFrame(frame.current);
          frame.current = null;
          targetView.current = displayedView.current;
          event.currentTarget.focus({ preventScroll: true });
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
          setDragging(true);
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (!start || event.pointerId !== start.id) return;
          pan(event.clientX - start.x, event.clientY - start.y);
          drag.current = { id: start.id, x: event.clientX, y: event.clientY };
        }}
        onLostPointerCapture={(event) => {
          if (drag.current?.id !== event.pointerId) return;
          drag.current = null;
          setDragging(false);
        }}
        onDragStart={(event) => event.preventDefault()}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          switch (event.key) {
            case 'ArrowLeft':
              pan(64, 0);
              break;
            case 'ArrowRight':
              pan(-64, 0);
              break;
            case 'ArrowUp':
              pan(0, 64);
              break;
            case 'ArrowDown':
              pan(0, -64);
              break;
            case '+':
            case '=':
              zoom(1.25, 0, event.currentTarget.clientHeight / 2);
              break;
            case '-':
              zoom(0.8, 0, event.currentTarget.clientHeight / 2);
              break;
            default:
              return;
          }
          event.preventDefault();
        }}
        onFocus={(event) => {
          if (event.target === event.currentTarget) return;
          const target = event.target.getBoundingClientRect();
          const region = event.currentTarget.getBoundingClientRect();
          const x =
            target.left < region.left || target.right > region.right
              ? (region.left + region.right - target.left - target.right) / 2
              : 0;
          const y =
            target.top < region.top || target.bottom > region.bottom
              ? (region.top + region.bottom - target.top - target.bottom) / 2
              : 0;
          if (x || y) pan(x, y);
        }}
      >
        <ul ref={diagram} className="recipe-diagram" style={{ transform: transform(initialView) }}>
          {children}
        </ul>
      </div>
    </div>
  );
}
