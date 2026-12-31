interface TitleScreenProps {
  visible: boolean;
  saveExists: boolean;
  sfxEnabled: boolean;
  onNewGame: () => void;
  onContinue: () => void;
  onToggleAudio: () => void;
}

/**
 * Minimal indie title screen on pure black with bare text options,
 * faint scanline flicker, and a slow breathing vignette.
 */
export function TitleScreen({
  visible,
  saveExists,
  sfxEnabled,
  onNewGame,
  onContinue,
  onToggleAudio,
}: TitleScreenProps) {
  return (
    <section
      aria-label="Title screen"
      aria-hidden={!visible}
      className={`vn-fade absolute inset-0 z-50 bg-black flex flex-col items-center justify-center transition-opacity duration-[900ms] ease-out ${
        visible
          ? 'opacity-100 pointer-events-auto'
          : 'opacity-0 pointer-events-none'
      }`}
    >
      {/* Barely visible slow breathing vignette */}
      <div
        className="vn-title-vignette absolute inset-0 pointer-events-none"
        aria-hidden="true"
      />
      {/* Ultra-faint slow CRT/film-grain scanline flicker */}
      <div
        className="vn-title-scanlines absolute inset-0 pointer-events-none"
        aria-hidden="true"
      />

      <div className="relative flex flex-col items-center text-center px-[6cqw]">
        <h1 className="font-dialogue text-[max(28px,6.4cqh)] font-normal tracking-[0.26em] text-[#ecece7] pl-[0.26em]">
          OUTPATIENT
        </h1>
        <p className="mt-[1.4cqh] font-ui text-[max(10px,1.5cqh)] tracking-[0.28em] text-white/38 uppercase pl-[0.28em]">
          observation record
        </p>

        <nav
          aria-label="Title menu"
          className="mt-[8.5cqh] flex flex-col items-center gap-[2.2cqh] font-ui text-[max(12px,1.85cqh)] tracking-[0.14em]"
        >
          <button
            type="button"
            tabIndex={visible ? 0 : -1}
            onClick={onNewGame}
            className="text-white/75 hover:text-white hover:underline underline-offset-[6px] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-1 focus-visible:outline-white/60"
          >
            [ NEW GAME ]
          </button>

          <button
            type="button"
            tabIndex={visible ? 0 : -1}
            onClick={onContinue}
            disabled={!saveExists}
            className={`transition-colors whitespace-nowrap shrink-0 focus-visible:outline-1 focus-visible:outline-white/60 ${
              saveExists
                ? 'text-white/65 hover:text-white hover:underline underline-offset-[6px] cursor-pointer'
                : 'text-white/22 cursor-default'
            }`}
          >
            [ CONTINUE ]
          </button>

          <button
            type="button"
            tabIndex={visible ? 0 : -1}
            aria-pressed={sfxEnabled}
            onClick={onToggleAudio}
            className={`hover:underline underline-offset-[6px] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-1 focus-visible:outline-white/60 ${
              sfxEnabled
                ? 'text-white/55 hover:text-white'
                : 'text-white/32 hover:text-white/70'
            }`}
          >
            {sfxEnabled ? '[ SFX / BGM: ON ]' : '[ SFX / BGM: OFF ]'}
          </button>
        </nav>
      </div>
    </section>
  );
}
