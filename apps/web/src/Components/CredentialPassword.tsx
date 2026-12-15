import { lazy, Suspense, useState } from "react";
import { defaults, generatePassword } from "../lib/passwordGenerator";
const Strength = lazy(() => import("./PasswordStrength"));

const choices = [
  ["upper", "Uppercase"], ["lower", "Lowercase"], ["digits", "Numbers"],
  ["symbols", "Special characters"], ["exclude", "Exclude ambiguous characters"],
] as const;

interface Props {
  generator?: boolean;
  value: string;
  shown: boolean;
  toggle: () => void;
  change: (value: string) => void;
}

export default function CredentialPassword({ value, shown, toggle, change, generator }: Props) {
  const [settings, setSettings] = useState(defaults);
  const [error, setError] = useState("");
  return <>
    <label>Password
      <input type={shown ? "text" : "password"} autoComplete="new-password" required={!generator} readOnly={generator}
        spellCheck={false} autoCapitalize="none" value={value} onChange={e => change(e.target.value)}/>
    </label>
    <div className="actions">
      <button type="button" onClick={toggle}>{shown ? "Hide" : "Reveal"} password</button>
    </div>
    {value && <Suspense fallback={<small>Checking strength...</small>}><Strength master={false} password={value}/></Suspense>}
    <details open={generator}>
      <summary>Password generator</summary>
      <label>Length (12–128)
        <input type="number" inputMode="numeric" min={12} max={128} value={settings.length || ""}
          onChange={e => setSettings({ ...settings, length: Number(e.target.value) })}/>
      </label>
      {choices.map(([name, label]) => <label key={name} className="check">
        <input type="checkbox" checked={settings[name]} onChange={e => setSettings({ ...settings, [name]: e.target.checked })}/>
        {label}
      </label>)}
      <button type="button" onClick={() => {
        try {
          const next = generatePassword(settings);
          if (shown) toggle();
          change(next);
          setError("");
        } catch (err) {
          setError(err instanceof Error ? err.message : "Generation failed.");
        }
      }}>Generate password</button>
      {error && <p role="alert">{error}</p>}
    </details>
  </>;
}
