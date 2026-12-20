// Inline drawings share the stage's lighting and scale independently of the canvas.
const stacks = '<rect x="14" y="5" width="36" height="54" rx="5"/><circle cx="32" cy="19" r="8"/><circle cx="32" cy="41" r="13"/><circle cx="32" cy="41" r="5" fill="currentColor"/>';
const mic = '<g transform="rotate(32 32 32)"><rect x="21" y="3" width="22" height="35" rx="11"/><path d="M23 12h18m-19 7h20m-20 7h20M16 25a16 16 0 0 0 32 0M32 41v18m-9 0h18"/></g>';
const instruments = {
 sub_bass:stacks, bass_stacks_r:stacks,
 drums:'<circle cx="32" cy="42" r="16"/><circle cx="32" cy="42" r="10"/><path d="m14 55 5-5m31 5-5-5M5 14v37M59 14v37M1 18l16-5M47 13l16 5M17 6l12 13m18-13L35 19"/><rect x="12" y="21" width="16" height="12" rx="3"/><rect x="36" y="21" width="16" height="12" rx="3"/>',
 piano_keys:'<g transform="rotate(-14 32 32)"><rect x="4" y="14" width="56" height="36" rx="4"/><path d="M13 15v34m9-34v34m10-34v34m10-34v34m9-34v34"/><path stroke-width="6" d="M13 15v20m9-20v20m20-20v20m9-20v20"/></g>',
 cymbals:'<ellipse cx="32" cy="22" rx="28" ry="6" transform="rotate(-12 32 22)"/><path d="M32 10v5m0 14v29m-16 0 16-15 16 15M8 30q23 11 49-6"/>',
 male_vocal:mic, female_vocal:'<g transform="translate(64 0) scale(-1 1)">'+mic+'</g>',
 guitar:'<path d="M28 19q-8-1-9 7t-9 8C-2 39 8 61 23 58q6-1 8-10c4-10 11-3 13-15L30 35 27 28Z"/><path d="m25 33 23-23 6 6-23 23M16 38l10 10M48 10l4-7 9 5-7 8Z"/>',
 bass_guitar:'<path d="M25 22q-8 1-9 9C-3 32 3 62 22 58q8-1 10-12c9-2 11-9 6-16L25 22Z"/><path d="M23 33 50 6l7 7-27 27m-16 1 8 8M51 4l9 9M46 5l-3-3m-2 9-3-3m17 11 3 3"/><circle cx="26" cy="36" r="5"/>',
 brass:'<path d="M8 31h30q11 0 19-14v36q-8-14-19-14H16q-7 0-7 6t7 6h18q8 0 8-10M5 26v10m13-16v23m9-23v23m9-23v23M15 19h6m3 0h6m3 0h6"/>',
 strings:'<g transform="rotate(34 32 32)"><path d="M30 5h5v35h-5zM26 19c-7-4-12 3-8 9q7 7-2 11c-11 20 42 24 32 0q-9-4-2-11c4-6-1-13-8-9M25 43h14m-7 0v13M27 7h11M53 3v52"/></g>'
};
export function illustration(id){
 return `<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">${instruments[id]}</svg>`;
}
