import { useState } from "react";
import { defaults, generatePassword } from "../lib/passwordGenerator";
import { evaluatePassword } from "../lib/passwordStrength";

const choices = [
  ["upper", "Uppercase"], ["lower", "Lowercase"], ["digits", "Numbers"],
  ["symbols", "Special characters"], ["exclude", "Exclude ambiguous characters"],
] as const;
const labels = ["Very weak", "Weak", "Fair", "Strong", "Very strong"];

interface Props {
  value: string;
  shown: boolean;
  toggle: () => void;
  change: (value: string) => void;
}

export default function CredentialPassword({ value, shown, toggle, change }: Props) {
  const [settings, setSettings] = useState(defaults);
  const [error, setError] = useState("");
  return <>
    <label>Password
      <input type={shown ? "text" : "password"} autoComplete="new-password" required
        spellCheck={false} autoCapitalize="none" value={value} onChange={e => change(e.target.value)}/>
    </label>
    <div className="record-actions">
      <button type="button" onClick={toggle}>{shown ? "Hide" : "Reveal"} password</button>
      {value && <small>Strength estimate · {labels[evaluatePassword(value).score]}</small>}
    </div>
    <details>
      <summary>Password generator</summary>
      <label>Length (12–128)
        <input type="number" min={12} max={128} value={settings.length || ""}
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
