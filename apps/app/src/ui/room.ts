import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

const ON_WEB = Platform.OS === 'web';

/** Safari on the iPhone puts the keyboard over the page, and moves what is seen. This is how much of the page isn't seen, over and under it. */
export function useRoom() {
  const [room, setRoom] = useState({ top: 0, bottom: 0 });
  useEffect(() => {
    const seen = ON_WEB ? window.visualViewport : undefined;
    if (!seen) return;
    const look = () => {
      // Zoomed in, the person moves around the page.
      const next = seen.scale > 1.01 ? { top: 0, bottom: 0 } : { top: Math.max(0, seen.offsetTop), bottom: Math.max(0, window.innerHeight - seen.offsetTop - seen.height) };
      setRoom((before) => (before.top === next.top && before.bottom === next.bottom ? before : next));
    };
    look();
    seen.addEventListener('resize', look);
    seen.addEventListener('scroll', look);
    return () => {
      seen.removeEventListener('resize', look);
      seen.removeEventListener('scroll', look);
    };
  }, []);
  return room;
}
