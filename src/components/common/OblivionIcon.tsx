import React from 'react';
import { useAudio } from '../../context/AudioContext';
import { WHITE_ICON_DATA, BLACK_ICON_DATA } from './iconData';

interface OblivionIconProps {
  size?: number;
  className?: string;
}

export const OblivionIcon: React.FC<OblivionIconProps> = ({ size = 26, className = '' }) => {
  const { themeSettings } = useAudio();
  const isLight = themeSettings.mode === 'light';

  return (
    <div
      className={`inline-flex items-center justify-center shrink-0 select-none overflow-hidden ${className}`}
      style={{ width: size, height: size }}
    >
      <img
        src={isLight ? BLACK_ICON_DATA : WHITE_ICON_DATA}
        alt="Oblivion"
        draggable={false}
        decoding="sync"
        loading="eager"
        className="w-full h-full object-contain block select-none pointer-events-none"
      />
    </div>
  );
};
