// Left panel artwork: original flat illustration (no stock photo, no third-party brand).
export function Hero() {
  return (
    <section className="hero" aria-hidden="false">
      <h2 className="hero-title">More Efficiency,<br />Better Care</h2>
      <div className="shape shape-a" />
      <div className="shape shape-b" />
      <svg className="hero-figure" viewBox="0 0 520 640" role="img" aria-label="Illustration of a smiling doctor in a white coat">
        {/* hair (back) */}
        <path d="M120 250c0-120 70-190 140-190s140 70 140 190c0 90 30 150 20 230H100c-10-80 20-140 20-230z" fill="#2b1b18" />
        {/* coat */}
        <path d="M20 640c0-110 50-170 140-200l100 40 100-40c90 30 140 90 140 200z" fill="#f5f7fb" />
        <path d="M260 480l-100-40-30 200h130zM260 480l100-40 30 200H260z" fill="#e6ebf4" />
        {/* top */}
        <path d="M185 450l75 30 75-30 12 190H173z" fill="#0f7a4f" />
        <path d="M232 452l28 50 28-50-28-14z" fill="#e0a98a" />
        {/* neck */}
        <path d="M225 380h70v60l-35 30-35-30z" fill="#d89a7a" />
        {/* face */}
        <ellipse cx="260" cy="290" rx="95" ry="115" fill="#e8b394" />
        {/* hair fringe */}
        <path d="M160 270c10-80 60-120 105-120 60 0 100 50 100 120-30-50-70-75-120-70-45 5-70 30-85 70z" fill="#2b1b18" />
        {/* eyes + brows */}
        <ellipse cx="222" cy="292" rx="9" ry="6" fill="#2b1b18" />
        <ellipse cx="298" cy="292" rx="9" ry="6" fill="#2b1b18" />
        <path d="M205 270q18-10 36 0M279 270q18-10 36 0" stroke="#2b1b18" strokeWidth="5" fill="none" strokeLinecap="round" />
        {/* smile */}
        <path d="M222 340q38 36 76 0z" fill="#fff" stroke="#b5654f" strokeWidth="4" strokeLinejoin="round" />
        {/* stethoscope */}
        <path d="M185 440c-30 60-20 130 40 150" stroke="#8a97ab" strokeWidth="8" fill="none" strokeLinecap="round" />
        <circle cx="228" cy="592" r="16" fill="#aab4c4" stroke="#8a97ab" strokeWidth="5" />
      </svg>
    </section>
  );
}
