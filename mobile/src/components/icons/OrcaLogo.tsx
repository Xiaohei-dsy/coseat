import Svg, { G, Path } from 'react-native-svg'
import { useMobileColors } from '../../theme/use-mobile-color-scheme'

type Props = {
  size?: number
  color?: string
}

export function OrcaLogo({ size = 24, color: colorProp }: Props) {
  const colors = useMobileColors()
  const color = colorProp ?? colors.textPrimary
  return (
    <Svg width={size} height={size} viewBox="0 0 160 160" fill="none">
      <G transform="translate(2.5, 0)">
        <Path
          d="M 138.01 54.17 A 63.5 63.5 0 1 0 138.01 105.83"
          fill="none"
          stroke={color}
          strokeWidth={17.5}
          strokeLinecap="round"
        />
        <G opacity={0.72}>
          <Path
            d="M 107.55 59.24 A 34.5 34.5 0 1 0 107.55 100.76"
            fill="none"
            stroke={color}
            strokeWidth={19}
            strokeLinecap="round"
          />
          <Path
            d="M 41.2 97.8 L 38.5 115.2 Q 38.3 116.6 39.7 116.4 L 58.2 115.5 L 54.5 103.5 Z"
            fill={color}
          />
        </G>
      </G>
    </Svg>
  )
}
