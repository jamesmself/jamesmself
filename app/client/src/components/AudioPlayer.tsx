interface Props {
  src: string;
  label: string;
}

export function AudioPlayer({ src, label }: Props) {
  return (
    <div className="audio-player">
      <span className="audio-label">{label}</span>
      <audio controls src={src} preload="metadata" />
    </div>
  );
}
