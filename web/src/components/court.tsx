import { JERSEY } from './jersey'

type Player = { x: number; y: number; team: 'home' | 'away' | 'open'; number?: number }

/** Trận 5 người, đội nhà còn thiếu hai: đúng tình huống ứng dụng giải quyết. */
const players: Player[] = [
  { x: 84, y: 204, team: 'home', number: 1 },
  { x: 178, y: 96, team: 'home', number: 4 },
  { x: 252, y: 204, team: 'home', number: 8 },
  { x: 190, y: 312, team: 'open' },
  { x: 312, y: 96, team: 'open' },
  { x: 468, y: 240, team: 'away', number: 10 },
  { x: 548, y: 100, team: 'away', number: 7 },
  { x: 560, y: 310, team: 'away', number: 5 },
]

const colors = {
  home: { fill: '#ffc629', text: '#14204a' },
  away: { fill: '#e0342a', text: '#ffffff' },
}

export function Court({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 720 420"
      className={className}
      role="img"
      aria-label="Sơ đồ sân bóng, đội vàng còn thiếu hai người"
    >
      <rect x="10" y="22" width="700" height="388" rx="10" fill="var(--court-edge)" />
      <rect x="10" y="10" width="700" height="388" rx="10" fill="var(--court)" />
      <g fill="none" stroke="#ffffff" strokeOpacity=".85" strokeWidth="4">
        <rect x="36" y="36" width="648" height="336" />
        <path d="M360 36v336M36 114a90 90 0 0 1 0 180M684 114a90 90 0 0 0 0 180" />
        <circle cx="360" cy="204" r="56" />
      </g>
      {players.map(({ x, y, team, number }) => (
        <g key={`${x}-${y}`} transform={`translate(${x - 36} ${y - 34}) scale(3)`}>
          {team === 'open' ? (
            <>
              <path
                d={JERSEY}
                fill="#ffffff"
                fillOpacity=".12"
                stroke="#ffffff"
                strokeWidth="1"
                strokeLinejoin="round"
                strokeDasharray="2 1.500"
              />
              <path d="M12 10.500v6M9 13.500h6" stroke="#ffffff" strokeWidth="1.300" />
            </>
          ) : (
            <>
              <path d={JERSEY} transform="translate(1.200 1.600)" fill="var(--court-edge)" />
              <path d={JERSEY} fill={colors[team].fill} />
              <text
                x="12"
                y="16.500"
                textAnchor="middle"
                fontSize="7.500"
                className="font-display font-extrabold"
                fill={colors[team].text}
              >
                {number}
              </text>
            </>
          )}
        </g>
      ))}
    </svg>
  )
}
