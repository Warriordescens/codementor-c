import { useState } from 'react';
import { getInitials } from '../../utils/formatters';

const SIZE_CLASSES = {
  sm: 'h-6 w-6 rounded-md text-[10px]',
  md: 'h-7 w-7 rounded-lg text-xs',
  lg: 'h-9 w-9 rounded-xl text-xs',
  xl: 'h-16 w-16 rounded-2xl text-lg',
  '2xl': 'h-[88px] w-[88px] rounded-2xl text-2xl',
};

/**
 * Avatar reutilizable: muestra la foto si existe y no falla al cargar;
 * si no, muestra las iniciales sobre el color del usuario.
 */
export default function UserAvatar({
  name = '',
  username = '',
  avatarUrl = null,
  avatarColor = '#6366f1',
  size = 'md',
  className = '',
}) {
  const [failedUrl, setFailedUrl] = useState(null);
  const displayName = name || username || 'CM';
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const showImage = Boolean(avatarUrl && failedUrl !== avatarUrl);

  if (showImage) {
    return (
      <img
        src={avatarUrl}
        alt={displayName}
        onError={() => setFailedUrl(avatarUrl)}
        className={`shrink-0 object-cover ring-1 ring-white/10 ${sizeClass} ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={displayName}
      className={`avatar-soft flex shrink-0 items-center justify-center font-bold text-white ring-1 ring-white/10 select-none ${sizeClass} ${className}`}
      style={{ backgroundColor: avatarColor || '#6366f1' }}
    >
      {getInitials(displayName)}
    </div>
  );
}
