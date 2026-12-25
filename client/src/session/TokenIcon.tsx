import { FaSkull } from 'react-icons/fa'
import { FiEye, FiFeather, FiHeart, FiMoon, FiShield, FiStar, FiSun, FiZap } from 'react-icons/fi'
import type { TokenSymbol } from '../socket'

const icons = {
  shield: FiShield, moon: FiMoon, star: FiStar, zap: FiZap,
  feather: FiFeather, eye: FiEye, sun: FiSun, heart: FiHeart,
}

export default function TokenIcon({ icon, label, corpse }: { icon: TokenSymbol; label: string; corpse?: boolean }) {
  if (corpse) return <FaSkull title="Corpse" />
  const Symbol = icon && icon !== 'default' ? icons[icon] : null
  return Symbol ? <Symbol aria-hidden="true" /> : <>{label}</>
}
