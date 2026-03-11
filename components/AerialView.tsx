import { useState, useEffect, useRef } from 'react';

export default function AerialView({ address }: { address: string }) {
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('Initializing Aerial View...');
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const fetchVideo = async () => {
      const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
      if (!apiKey) {
        setStatus('Google Maps API Key missing');
        return;
      }

      try {
        setStatus('Looking up aerial footage...');
        const urlParameter = new URLSearchParams();
        urlParameter.set('address', address);
        urlParameter.set('key', apiKey);
        
        const response = await fetch(`https://aerialview.googleapis.com/v1/videos:lookupVideo?${urlParameter.toString()}`);
        const videoResult = await response.json();

        if (videoResult.state === 'PROCESSING') {
          setStatus('Video is still processing...');
        } else if (videoResult.error && videoResult.error.code === 404) {
          setStatus('Aerial view not available for this location.');
        } else if (videoResult.uris?.MP4_MEDIUM?.landscapeUri) {
          setVideoUrl(videoResult.uris.MP4_MEDIUM.landscapeUri);
          setStatus('');
        } else {
          setStatus('Aerial view not available.');
        }
      } catch (error) {
        setStatus('Failed to load Aerial View.');
      }
    };

    if (address) {
      fetchVideo();
    }
  }, [address]);

  if (status) {
    return (
      <div className="mt-4 bg-[#030712]/60 p-3 rounded-sm border border-cyan-500/20 font-mono">
        <div className="text-cyan-500/50 text-[10px] uppercase mb-1">Aerial View Status</div>
        <div className="text-cyan-100/70 text-xs italic">{status}</div>
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-2">
      <h3 className="text-[10px] uppercase tracking-widest text-cyan-500 font-mono border-b border-cyan-500/20 pb-2">Aerial View</h3>
      <div className="relative w-full aspect-video rounded-sm overflow-hidden border border-cyan-500/30 bg-black/50 cursor-pointer group">
        {videoUrl && (
          <video 
            ref={videoRef}
            className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" 
            muted 
            autoPlay 
            loop 
            src={videoUrl}
            onClick={() => {
              if (videoRef.current) {
                videoRef.current.paused ? videoRef.current.play() : videoRef.current.pause();
              }
            }}
          />
        )}
        <div className="absolute inset-0 pointer-events-none border border-cyan-500/10 mix-blend-overlay"></div>
      </div>
    </div>
  );
}
