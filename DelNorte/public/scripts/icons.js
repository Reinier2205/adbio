/**
 * Shared inline SVG icons.
 * Loaded before the page scripts so they can be reused everywhere.
 */

/** Lawn bowls icon — a green bowl with highlight. */
function lawnBowlsIcon(size) {
    size = size || 20;
    return `<span style="display:inline-flex;align-items:center;vertical-align:middle;"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="${size}" height="${size}" aria-hidden="true"><ellipse cx="20" cy="21" rx="16" ry="15" fill="#2A5F3F"/><circle cx="14" cy="15" r="3" fill="#F5F0E8" opacity="0.9"/><ellipse cx="25" cy="14" rx="5" ry="3" fill="white" opacity="0.15" transform="rotate(-20 25 14)"/></svg></span>`;
}
