import { Fragment, useEffect, useRef, useState } from "react";
import { parseTemplate } from "../grader/assemble.js";
import { highlight } from "./highlight";
import WordBank from "./WordBank";

type Props = {
  template: string;
  values: string[];
  onChange: (values: string[]) => void;
  onSubmit?: () => void;
  wrong?: boolean[];
  autoFocus?: boolean;
  disabled?: boolean;
  /** Show the tappable token bank (touch screens; also fine with a mouse). */
  bank?: boolean;
  /** Stable key for the token bank order, e.g. the exercise id. */
  bankKey?: string;
};

/** Read-only highlighted code with inline text boxes for each [[blank]]. */
export default function FillCode({ template, values, onChange, onSubmit, wrong = [], autoFocus, disabled, bank, bankKey }: Props) {
  const { parts, blanks } = parseTemplate(template);
  const [active, setActive] = useState(0);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const firstEl = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    // On a phone the keyboard covers the exercise; the bank makes typing optional, so only desktop autofocuses.
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    if (autoFocus && !coarse) firstEl.current?.focus({ preventScroll: true });
  }, [template, autoFocus]);

  // Keep the active blank within range when the template changes.
  useEffect(() => {
    if (active > blanks.length - 1) setActive(blanks.length ? blanks.length - 1 : 0);
  }, [blanks.length, active]);

  const fillActive = (token: string) => {
    const next = [...values];
    while (next.length < blanks.length) next.push("");
    next[active] = token;
    onChange(next);
    if (active < blanks.length - 1) setActive(active + 1);
  };

  const undo = () => {
    const target = values[active] ? active : Math.max(0, active - 1);
    if (!values[target]) return;
    const next = [...values];
    next[target] = "";
    onChange(next);
    setActive(target);
  };

  return (
    <div className="fillcode-box">
      <pre className="codeview fillcode">
        {parts.map((p: string, i: number) => (
          <Fragment key={i}>
            {highlight(p, `p${i}-`)}
            {i < blanks.length && (
              <input
                ref={(el) => {
                  inputs.current[i] = el;
                  if (i === 0) firstEl.current = el;
                }}
                className={"blank" + (wrong[i] ? " blank-wrong" : "") + (bank && i === active ? " blank-active" : "")}
                aria-label={`Blank ${i + 1} of ${blanks.length} in the code${bank ? ", tap a token below to fill it" : ""}`}
                aria-invalid={wrong[i] ? true : undefined}
                spellCheck={false}
                autoCapitalize="off"
                autoComplete="off"
                autoCorrect="off"
                disabled={disabled}
                value={values[i] ?? ""}
                style={{ width: `${Math.max(3, (values[i] ?? "").length, blanks[i].answer.length) + 1.5}ch` }}
                onFocus={() => setActive(i)}
                onChange={(e) => {
                  const next = [...values];
                  while (next.length < blanks.length) next.push("");
                  next[i] = e.target.value;
                  onChange(next);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if ((e.ctrlKey || e.metaKey) || i === blanks.length - 1) onSubmit?.();
                    else inputs.current[i + 1]?.focus();
                  }
                }}
              />
            )}
          </Fragment>
        ))}
      </pre>
      {bank && !disabled && (
        <WordBank
          blanks={blanks}
          bankKey={bankKey ?? template.slice(0, 64)}
          label="Tap a token to fill the highlighted blank. Tap a filled blank to retype it."
          onToken={fillActive}
          onUndo={undo}
        />
      )}
    </div>
  );
}