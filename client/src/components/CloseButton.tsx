import { FiX } from 'react-icons/fi'
import './CloseButton.css'

type Props = { label: string; onClick: () => void; disabled?: boolean; className?: string }

export default function CloseButton({ label, className = '', ...props }: Props) {
  return <button type="button" className={`close-button ${className}`} aria-label={label} {...props}>
    <FiX aria-hidden="true" />
  </button>
}
