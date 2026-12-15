import { useMemo } from "react";

import {
  evaluatePassword,
  MIN_MASTER_PASSWORD_LENGTH,
} from "../lib/passwordStrength";

interface PasswordStrengthProps {
  password: string;
  master?: boolean;
  userInputs?: string[];
}

const LABELS = [
  "Very weak",
  "Weak",
  "Fair",
  "Strong",
  "Very strong",
];

const COLORS = [
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#16a34a",
];

const PasswordStrength = ({
  password,
  userInputs = [],
  master = true,
}: PasswordStrengthProps) => {
  const result = useMemo(
    () => evaluatePassword(password, userInputs),
    [password, userInputs]
  );

  if (!password) {
    return null;
  }

  const score = result.score;

  return (
    <div className="password-strength">
      <div className="strength-bars">
        {[0, 1, 2, 3, 4].map((index) => (
          <div
            key={index}
            className="strength-bar"
            style={{
              backgroundColor:
                index <= score
                  ? COLORS[score]
                  : "var(--line)",
            }}
          />
        ))}
      </div>

      <p>
        Password strength: {LABELS[score]}
      </p>

      {master && password.length <
        MIN_MASTER_PASSWORD_LENGTH && (
        <small>
          At least 16 characters required.
        </small>
      )}

      {result.feedback.warning && (
        <small>
          {result.feedback.warning}
        </small>
      )}

      {result.feedback.suggestions.map(
        (suggestion) => (
          <small key={suggestion}>
            {suggestion}
          </small>
        )
      )}
    </div>
  );
};

export default PasswordStrength;