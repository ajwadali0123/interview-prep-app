import type React from 'react';

type MediaElementProps = React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
  audio?: boolean;
  slot?: string;
  showduration?: boolean;
  mediacontroller?: string;
};

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'media-controller': MediaElementProps;
      'media-control-bar': MediaElementProps;
      'media-play-button': MediaElementProps;
      'media-time-range': MediaElementProps;
      'media-time-display': MediaElementProps;
      'media-mute-button': MediaElementProps;
      'media-volume-range': MediaElementProps;
      'media-fullscreen-button': MediaElementProps;
      'media-playback-rate-button': MediaElementProps;
    }
  }
}

export {};
