/* Global effect intensity, written by applySettings() and read where a flash is drawn.
   FLASH EFFECTS = REDUCED keeps the damage cue at 20% instead of removing it. */
export const fx = { flash: 1 };

export function applyFxSettings(settings){
  fx.flash = settings && settings.flashFx === false ? 0.2 : 1;
}
