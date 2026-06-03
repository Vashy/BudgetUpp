import { sanitizeAmount } from '../utils/formatters.js'

// Controlled money input — accepts only digits, thousands dots and one decimal comma.
// Filters typing and paste alike. `onChange` receives the sanitized string.
export default function AmountInput({ value, onChange, ...rest }) {
  return (
    <input
      type="text"
      inputMode="decimal"
      value={value}
      onChange={(e) => onChange(sanitizeAmount(e.target.value))}
      {...rest}
    />
  )
}
