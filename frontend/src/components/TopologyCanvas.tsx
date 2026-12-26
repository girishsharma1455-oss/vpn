export function TopologyCanvas() {
  return (
    <div className="relative w-full max-w-[540px] select-none" aria-hidden="true">
      <svg
        viewBox="0 0 540 340"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-auto"
      >
        <defs>
          <radialGradient id="hubGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#3B82A6" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#3B82A6" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Subtle coordinate rings centered on HQ Gateway */}
        <circle cx="270" cy="170" r="142" stroke="#26313D" strokeWidth="1" strokeDasharray="3 6" />
        <circle cx="270" cy="170" r="88" stroke="#26313D" strokeWidth="1" />
        <circle cx="270" cy="170" r="76" fill="url(#hubGlow)" />

        {/* Secondary mesh links */}
        <path d="M110 88 L270 170" stroke="#26313D" strokeWidth="1.25" />
        <path d="M432 94 L270 170" stroke="#26313D" strokeWidth="1.25" />
        <path d="M126 266 L270 170" stroke="#26313D" strokeWidth="1.25" />
        <path d="M418 258 L270 170" stroke="#26313D" strokeWidth="1.25" />
        <path d="M110 88 L126 266" stroke="#1E2731" strokeWidth="1" />
        <path d="M432 94 L418 258" stroke="#1E2731" strokeWidth="1" />

        {/* Animated encrypted tunnel flows */}
        <path
          d="M110 88 L270 170"
          stroke="#3B82A6"
          strokeWidth="1.75"
          strokeDasharray="6 14"
          className="tunnel-flow"
        />
        <path
          d="M270 170 L432 94"
          stroke="#3B82A6"
          strokeWidth="1.75"
          strokeDasharray="6 14"
          className="tunnel-flow-reverse"
        />
        <path
          d="M126 266 L270 170"
          stroke="#2E9E7A"
          strokeWidth="1.5"
          strokeDasharray="5 16"
          className="tunnel-flow"
        />
        <path
          d="M270 170 L418 258"
          stroke="#3B82A6"
          strokeWidth="1.5"
          strokeDasharray="5 16"
          className="tunnel-flow-reverse"
        />

        {/* Edge Relay Nodes */}
        <g>
          <circle cx="110" cy="88" r="18" fill="#171E26" stroke="#344354" strokeWidth="1.25" />
          <circle cx="110" cy="88" r="4" fill="#3B82A6" />
          <text x="110" y="58" textAnchor="middle" fill="#8FA1B3" fontSize="11.5" fontFamily="var(--font-ibm-plex-sans), sans-serif">
            us-west-2
          </text>
        </g>

        <g>
          <circle cx="432" cy="94" r="18" fill="#171E26" stroke="#344354" strokeWidth="1.25" />
          <circle cx="432" cy="94" r="4" fill="#3B82A6" />
          <text x="432" y="64" textAnchor="middle" fill="#8FA1B3" fontSize="11.5" fontFamily="var(--font-ibm-plex-sans), sans-serif">
            eu-central-1
          </text>
        </g>

        <g>
          <circle cx="126" cy="266" r="18" fill="#171E26" stroke="#344354" strokeWidth="1.25" />
          <circle cx="126" cy="266" r="4" fill="#2E9E7A" />
          <text x="126" y="302" textAnchor="middle" fill="#8FA1B3" fontSize="11.5" fontFamily="var(--font-ibm-plex-sans), sans-serif">
            us-east-1
          </text>
        </g>

        <g>
          <circle cx="418" cy="258" r="18" fill="#171E26" stroke="#344354" strokeWidth="1.25" />
          <circle cx="418" cy="258" r="4" fill="#3B82A6" />
          <text x="418" y="294" textAnchor="middle" fill="#8FA1B3" fontSize="11.5" fontFamily="var(--font-ibm-plex-sans), sans-serif">
            ap-south-1
          </text>
        </g>

        {/* Central HQ Gateway Node */}
        <g>
          <circle cx="270" cy="170" r="28" fill="#171E26" stroke="#3B82A6" strokeWidth="1.5" />
          <circle cx="270" cy="170" r="13" fill="#0F1419" stroke="#26313D" strokeWidth="1.25" />
          <circle cx="270" cy="170" r="4.5" fill="#E8EEF3" />
          <text x="270" y="218" textAnchor="middle" fill="#E8EEF3" fontSize="12" fontWeight="500" fontFamily="var(--font-ibm-plex-sans), sans-serif">
            Primary gateway
          </text>
        </g>
      </svg>
    </div>
  );
}
