import { useState } from 'react';

export function AuthStaticBackdrop() {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#020713]"
      aria-hidden="true"
    >
      {!imgFailed ? (
        <img
          src="/auth-bg.jpg"
          alt=""
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-center select-none"
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 26% 52%, rgba(19, 170, 255, 0.25) 0%, rgba(7, 85, 219, 0.14) 38%, rgba(2, 7, 19, 0.98) 74%)',
          }}
        />
      )}

      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(2,7,19,0.18) 0%, rgba(2,7,19,0.14) 48%, rgba(2,7,19,0.52) 100%)',
        }}
      />
    </div>
  );
}
