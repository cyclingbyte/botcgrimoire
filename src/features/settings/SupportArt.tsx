import { useId } from 'react'

export const PhysicalGrimoire = () => {
  const pages = useId()
  const leaf = useId()
  const hatching = useId()
  return (
    <svg aria-hidden viewBox="0 0 112 100">
      <defs>
        <linearGradient id={pages} x1="0" x2="1" y1="0" y2="0">
          <stop stopColor="#f8dfaf"/><stop offset=".2" stopColor="#fff5db"/><stop offset=".41" stopColor="#f4e3bf"/>
          <stop offset=".496" stopColor="#c59d7c"/><stop offset=".53" stopColor="#e0bf98"/><stop offset=".72" stopColor="#fff2cd"/>
          <stop offset=".94" stopColor="#faeac7"/><stop offset="1" stopColor="#ebc799"/>
        </linearGradient>
        <linearGradient id={leaf} x1="0" y1="0" x2=".95" y2=".6">
          <stop stopColor="#fff8df"/><stop offset=".68" stopColor="#f7e2bb"/><stop offset="1" stopColor="#ca976e"/>
        </linearGradient>
        <pattern id={hatching} width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
          <path d="M1 0V3" stroke="#43202a" strokeWidth=".85"/>
        </pattern>
      </defs>
      <g strokeLinecap="round" strokeLinejoin="round" transform="rotate(-7 56 52)">
        <path d="M5 80Q34 80 46 86T66 86Q84 81 108 80Q98 88 71 89Q56 99 37 88T5 80" fill="#421724" opacity=".14"/>
        <g fill="#521129" stroke="#39151f" strokeWidth="2.6">
          <path d="M8 24L48 25Q56 28 64 25L103 24L108 76Q109 80 104 80Q76 80 66 84Q56 93 46 84Q34 79 7 80Q3 80 4 76Z"/>
          <path d="M8 23Q36 22 56 30Q77 22 103 23L108 74Q83 73 66 79Q56 88 46 79Q26 73 4 74Z" fill="#9d273b" strokeWidth="1.8"/>
        </g>
        <path d="M6 77Q35 76 46 82M66 82Q81 77 104 77" stroke="#d56d58" strokeWidth="1.4" fill="none"/>
        <path d="M13 21C26 24 48 18 56 29C66 18 81 24 98 21L103 72C84 77 69 70 56 82C42 71 28 77 9 72Z" fill="#d9b48d" stroke="#4b1f26" strokeWidth="2.2"/>
        <path d="M9 65C25 70 43 65 56 77C70 65 86 70 102 65L103 72Q73 72 56 81Q40 73 9 72Z" fill={`url(#${hatching})`} opacity=".55"/>
        <path d="M11 70C25 74 42 68 55 79M58 78C71 68 88 73 102 70" fill="none" stroke="#83513f" strokeWidth="1.2"/>
        <path d="M14 15C29 20 44 14 56 25C68 14 83 21 97 15L101 67C85 73 70 66 56 77C42 66 27 73 11 67Z" fill={`url(#${pages})`} stroke="#44202a" strokeWidth="2.5"/>
        <g fill="none">
          <path d="M18 20Q27 22 36 21M60 26C72 18 82 24 94 20M15 63Q29 68 39 66M65 67Q78 64 89 65M56 26V76" stroke="#a47455" strokeWidth="1.15"/>
          <path d="M51 25L52 69M61 27L60 66" stroke="#fef0ce" strokeWidth="1.7"/>
          <path d="M16 24L14 56M94 23L96 59M49 68L45 66M24 64H36" stroke="#c7906a" strokeWidth=".95"/>
        </g>
        <path d="M40 23Q45 24 51 27L52 71Q44 67 38 68Z" fill={`url(#${hatching})`} opacity=".21"/>
        <g fill="#621e2c">
          <path d="M32.3 26A6.5 6.5 0 1 0 38 35A7 7 0 0 1 32.3 26Z"/>
          <path d="M21 32l1 2.4 2 .7-2 1-.8 2-.8-2-2-1 2-.7ZM42 28l.8 1.8 1.6.7-1.6.5-.8 1.8-.6-1.8-1.6-.5 1.6-.7Z"/>
          <path d="M17 60L17 54L22 48L27 54V51L33 45L33 58H36V47H34L38 42L40 33L42 42L46 47H44V60L48 56L50 64Q37 60 17 60Z"/>
          <path d="M20 49V45H22V49M30 46V42H31V46M40 32V38" stroke="#621e2c" strokeWidth="1.2"/>
          <g fill="#ffebbc"><circle cx="40" cy="50.3" r="2.6"/><path d="M20 55H22V58H20ZM29 52H31V55H29ZM39 56Q40 53 41 56V60H39Z"/></g>
          <path d="M40 48.8V50.4L41.3 51.2" fill="none" stroke="#621e2c" strokeWidth=".85"/>
        </g>
        <path d="M64 32L78 29L77 33L76 32L72 32V44L74 44L74 46L67 47L67 45L69 45V33L65 34L64 36Z" fill="#922539"/>
        <g stroke="#643039" strokeWidth="2.15" fill="none">
          <path d="M81 31L90 30M80 37L91 36M79 43L87 42M65 53Q77 49 91 50M65 59Q76 56 90 56M66 64L77 62"/>
        </g>
        <path d="M82 68L90 67L91 88L86 84L81 90Z" fill="#a82139" stroke="#4c1823" strokeWidth="1.7"/>
        <path d="M84 70L84 82" stroke="#e48569" strokeWidth="1.3"/>
        <g opacity="0" stroke="#512531" strokeWidth="1.7">
          <animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="0;.035;.13;.8;.96;1" dur="1.2s" begin="indefinite" restart="whenNotActive" fill="freeze"/>
          <path fill={`url(#${leaf})`} d="M56 25C68 14 83 21 97 15L101 67C85 73 70 66 56 77Z">
            <animate attributeName="d" dur="1.2s" begin="indefinite" restart="whenNotActive" keyTimes="0;.12;.32;.48;.62;.85;1" values="
            M56 25C68 14 83 21 97 15L101 67C85 73 70 66 56 77Z;
            M56 25C69 13 83 20 98 11L99 65C84 72 70 66 56 77Z;
            M56 25C67 9 77 14 85 5L84 55C76 64 68 60 56 77Z;
            M56 25C56 10 54 11 53 4L54 56C55 68 56 65 56 77Z;
            M56 25C48 9 30 18 23 5L22 57C30 63 44 59 56 77Z;
            M56 25C43 13 28 20 14 14L11 66C27 71 42 66 56 77Z;
            M56 25C44 14 29 20 14 15L11 67C27 73 42 66 56 77Z"/>
          </path>
        </g>
      </g>
    </svg>
  )
}
