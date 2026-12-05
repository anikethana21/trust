export default function Loading() {
  return (
    <div className="page-loading-shell" role="status" aria-label="Loading Shree Paanchajanya Charitable Trust">
      <div className="chakra-loader-card">
        <div className="chakra-loader-stage">
          <img src="/images/chakra.png" alt="" className="chakra-spinner chakra-spinner--hero" />
          <img src="/images/logo.png" alt="Shree Paanchajanya Logo" className="chakra-loader-logo" />
        </div>
        <div className="chakra-loader-title">ಶ್ರೀ ಪಾಂಚಜನ್ಯ ಚಾರಿಟಬಲ್ ಟ್ರಸ್ಟ್</div>
        <div className="chakra-loader-sub">Loading Seva Portal...</div>
      </div>
    </div>
  );
}
