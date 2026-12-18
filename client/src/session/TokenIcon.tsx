import { FiEye, FiFeather, FiHeart, FiMoon, FiShield, FiStar, FiSun, FiZap } from 'react-icons/fi'
import type { TokenSymbol } from '../socket'

const icons = {
  shield: FiShield, moon: FiMoon, star: FiStar, zap: FiZap,
  feather: FiFeather, eye: FiEye, sun: FiSun, heart: FiHeart,
}

export default function TokenIcon({ icon, label }: { icon: TokenSymbol; label: string }) {
  const Symbol = icon && icon !== 'default' ? icons[icon] : null
  return Symbol ? <Symbol aria-hidden="true" /> : <>{label}</>
}
