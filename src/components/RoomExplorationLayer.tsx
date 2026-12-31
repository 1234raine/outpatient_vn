import type { MouseEvent } from 'react';
import type { RoomDefinition, RoomHotspot } from '../vn/types';

interface RoomExplorationLayerProps {
  room: RoomDefinition;
  inspectedIds: ReadonlySet<string>;
  visible: boolean;
  notice: string | null;
  saveExists: boolean;
  onSelectHotspot: (hotspot: RoomHotspot) => void;
  onContinue: () => void;
  onBack: () => void;
  onSave: () => void;
  onLoad: () => void;
}

function getLabelPositionClass(align: RoomHotspot['labelAlign']): string {
  switch (align) {
    case 'left':
      return 'right-[calc(50%+14px)] top-1/2 -translate-y-1/2 items-end text-right';
    case 'right':
      return 'left-[calc(50%+14px)] top-1/2 -translate-y-1/2 items-start text-left';
    case 'top':
      return 'left-1/2 -translate-x-1/2 bottom-[calc(50%+14px)] items-center text-center';
    case 'bottom':
    default:
      return 'left-1/2 -translate-x-1/2 top-[calc(50%+14px)] items-center text-center';
  }
}

export function RoomExplorationLayer({
  room,
  inspectedIds,
  visible,
  notice,
  saveExists,
  onSelectHotspot,
  onContinue,
  onBack,
  onSave,
  onLoad,
}: RoomExplorationLayerProps) {
  const requiredHotspots = room.hotspots.filter((h) => h.required);
  const inspectedRequiredCount = requiredHotspots.filter((h) =>
    inspectedIds.has(h.id),
  ).length;
  const allRequiredInspected =
    requiredHotspots.length > 0 &&
    inspectedRequiredCount >= requiredHotspots.length;

  const stop = (event: MouseEvent<HTMLElement>) => {
    event.stopPropagation();
  };

  return (
    <div
      className={`vn-fade absolute inset-0 z-10 transition-opacity duration-[650ms] ease-out ${
        visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
      aria-hidden={!visible}
      onClick={stop}
    >
      {/* Clickable room hotspots */}
      {room.hotspots.map((hotspot) => {
        const isInspected = inspectedIds.has(hotspot.id);
        const labelPos = getLabelPositionClass(hotspot.labelAlign);

        return (
          <button
            key={hotspot.id}
            type="button"
            tabIndex={visible ? 0 : -1}
            onClick={() => onSelectHotspot(hotspot)}
            aria-label={`${hotspot.label}${isInspected ? ' (inspected)' : ''}`}
            style={{
              left: `${hotspot.x}%`,
              top: `${hotspot.y}%`,
              width: `${hotspot.width}%`,
              height: `${hotspot.height}%`,
              zIndex: hotspot.zIndex ?? 1,
            }}
            className="group absolute bg-transparent cursor-crosshair focus-visible:outline-1 focus-visible:outline-white/45 transition-colors"
          >
            {/* Subtle centered crosshair marker */}
            <span
              className={`pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[14px] h-[14px] transition-opacity duration-200 ${
                isInspected
                  ? 'opacity-35 group-hover:opacity-85 group-focus-visible:opacity-85'
                  : 'opacity-70 group-hover:opacity-100 group-focus-visible:opacity-100'
              }`}
              aria-hidden="true"
            >
              <span className="absolute left-1/2 top-0 -translate-x-1/2 w-px h-full bg-white/90" />
              <span className="absolute top-1/2 left-0 -translate-y-1/2 h-px w-full bg-white/90" />
              {isInspected && (
                <span className="absolute -right-[10px] -top-[9px] font-ui text-[9px] leading-none text-white/85">
                  ✓
                </span>
              )}
            </span>

            {/* Minimal hover / focus text label */}
            <span
              className={`pointer-events-none absolute flex flex-col gap-0.5 whitespace-nowrap bg-black/80 border border-white/15 px-2.5 py-1 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 ${labelPos}`}
            >
              <span
                className={`font-ui text-[max(11px,1.55cqh)] tracking-[0.03em] ${
                  isInspected ? 'text-white/60' : 'text-[#f4f4f1]'
                }`}
              >
                {isInspected ? `✓ ${hotspot.label}` : hotspot.label}
              </span>
              <span className="font-ui text-[max(10px,1.35cqh)] tracking-[0.04em] text-white/55">
                {isInspected ? '[ Inspected ]' : '[ Inspect ]'}
              </span>
            </span>
          </button>
        );
      })}

      {/* Quiet bottom bar: progress on left, continue prompt when ready, bare controls on right */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[10cqh] bg-black/48 border-t border-white/12 flex items-center justify-between px-[3cqw] z-20 font-ui text-[max(11px,1.6cqh)] tracking-[0.03em]">
        <div className="pointer-events-auto flex items-center gap-[2cqw]">
          <span className="text-white/55 tabular-nums whitespace-nowrap shrink-0">
            {inspectedRequiredCount} / {requiredHotspots.length} inspected
          </span>

          {allRequiredInspected && (
            <button
              type="button"
              tabIndex={visible ? 0 : -1}
              onClick={onContinue}
              className="whitespace-nowrap shrink-0 text-[#f4f4f1] hover:text-white underline underline-offset-4 decoration-white/45 hover:decoration-white transition-colors cursor-pointer focus-visible:outline-1 focus-visible:outline-white/60"
            >
              {room.continueLabel ?? '[ Door opening... ] Continue →'}
            </button>
          )}
        </div>

        <nav
          aria-label="Exploration controls"
          className="pointer-events-auto flex items-center gap-[1.6cqw]"
        >
          {notice && (
            <span className="text-white/50 mr-[0.4cqw]" aria-live="polite">
              {notice}
            </span>
          )}
          <button
            type="button"
            tabIndex={visible ? 0 : -1}
            onClick={onBack}
            className="whitespace-nowrap shrink-0 px-0.5 py-0.5 text-white/55 hover:text-white transition-colors focus-visible:outline-1 focus-visible:outline-white/60 cursor-pointer"
          >
            Back
          </button>
          <button
            type="button"
            tabIndex={visible ? 0 : -1}
            onClick={onSave}
            className="whitespace-nowrap shrink-0 px-0.5 py-0.5 text-white/55 hover:text-white transition-colors focus-visible:outline-1 focus-visible:outline-white/60 cursor-pointer"
          >
            Save
          </button>
          <button
            type="button"
            tabIndex={visible ? 0 : -1}
            onClick={onLoad}
            className={`whitespace-nowrap shrink-0 px-0.5 py-0.5 transition-colors focus-visible:outline-1 focus-visible:outline-white/60 cursor-pointer ${
              saveExists
                ? 'text-white/55 hover:text-white'
                : 'text-white/35 hover:text-white/70'
            }`}
          >
            Load
          </button>
        </nav>
      </div>
    </div>
  );
}
