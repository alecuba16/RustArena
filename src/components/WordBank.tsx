import { useEffect, useMemo, useRef, useState } from "react";
import { outputBankTokens, wordBankTokens, type TokenSource } from "./tokens";

type Props = {
  /** What each tap can fill: every accepted answer of the exercise's blanks. */
  blanks?: TokenSource[];
  /** A predict-the-output answer, tokenized into tappable pieces instead. */
  output?: string;
  /** Stable per-exercise key so the token order doesn't jump between renders. */
  bankKey: string;
  /** Where a tap goes: for blanks, the blank index to fill; for output, append. */
  onToken: (token: string) => void;
  /** Remove the last thing added (a blank's value, or the answer's last token). */
  onUndo: () => void;
  disabled?: boolean;
  /** Label shown above the buttons; defaults differ for blanks vs output. */
  label?: string;
};

/**
 * The puzzle piece of fill-in exercises on touch screens: a row of tappable tokens
 * (answers + distractors, shuffled). One tap fills the active blank; the bank also
 * serves predict-the-output drills where taps build the answer.
 */
export default function WordBank({ blanks, output, bankKey, onToken, onUndo, disabled, label }: Props) {
  const tokens = useMemo(() => (output != null ? outputBankTokens(output, bankKey) : wordBankTokens(blanks ?? [], bankKey)), [blanks, output, bankKey]);
  const last = useRef<HTMLButtonElement | null>(null);
  const [flash, setFlash] = useState(false);
  const flashTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(flashTimer.current), []);

  const tap = (token: string) => {
    if (disabled) return;
    onToken(token);
    // A quick pulse so the learner sees the tap landed even while the phone keyboard is closed.
    setFlash(true);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(false), 180);
  };

  return (
    <div className={"wordbank" + (flash ? " wordbank-flash" : "")} role="group" aria-label={label ?? "Answer tokens"}>
      {label != null && <span className="wordbank-label">{label}</span>}
      {tokens.map((t) => (
        <button key={t} type="button" className="wordtoken" disabled={disabled} aria-label={`Use ${t === "\n" ? "a line break" : t}`} onClick={() => tap(t)}>
          {t === "\n" ? "⏎ line" : t}
        </button>
      ))}
      <button
        type="button"
        className="wordtoken wordtoken-undo"
        disabled={disabled}
        aria-label="Undo the last token"
        ref={last}
        onClick={() => {
          if (!disabled) onUndo();
        }}
      >
        ⌫ Undo
      </button>
    </div>
  );
}