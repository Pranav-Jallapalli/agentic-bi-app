function DisclosurePanel({
  title,
  description,
  icon,
  children,
  open = false,
  className = '',
}) {
  return (
    <details className={`panel compact-panel disclosure-panel ${className}`} open={open}>
      <summary>
        <span className="disclosure-icon" aria-hidden="true">{icon}</span>
        <span className="disclosure-heading">
          <strong>{title}</strong>
          <small>{description}</small>
        </span>
        <span className="disclosure-arrow" aria-hidden="true" />
      </summary>
      <div className="disclosure-content">{children}</div>
    </details>
  );
}

export default DisclosurePanel;
