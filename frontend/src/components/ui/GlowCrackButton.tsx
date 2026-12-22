import React from 'react';

export interface GlossyActionButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  href?: string;
  children?: React.ReactNode;
}

export const GlowCrackButton: React.FC<GlossyActionButtonProps> = ({
  href,
  children,
  className = '',
  style,
  ...props
}) => {
  const content = (
    <span className="btn-glossy-text">
      {children || (
        <>
          Inquire &amp; Book <span className="arrow">&rarr;</span>
        </>
      )}
    </span>
  );

  if (href) {
    return (
      <a
        href={href}
        className={`btn-glossy-amber ${className}`}
        style={{ textDecoration: 'none', ...style }}
      >
        {content}
      </a>
    );
  }

  return (
    <button
      type="button"
      className={`btn-glossy-amber ${className}`}
      style={style}
      {...props}
    >
      {content}
    </button>
  );
};
