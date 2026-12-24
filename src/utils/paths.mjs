export const postPath = slug => `/blog/${slug}/`;
export const tagPath = tag => `/tags/${encodeURIComponent(tag)}/`;
export const socialImagePath = slug => slug ? '/images/og/' + slug + '.png' : '/images/og.png';
