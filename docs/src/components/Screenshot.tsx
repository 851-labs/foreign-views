import { createContext, useContext, useState, type RefObject } from "react";
import { Icon } from "./Icon";

export const Media = createContext((file: string) => "media/" + file);
export interface Picture { name: string; src: string; alt: string }
export const Enlarge = createContext<(image: Picture) => void>(() => {});

export function Screenshot({ file, name, alt, width, height }: {
  file: string; name: string; alt: string; width: number; height: number;
}) {
  const src = useContext(Media)(file);
  const show = useContext(Enlarge);
  return <figure data-app={name}>
    <button type="button" aria-label={"Enlarge " + name + " screenshot"} aria-haspopup="dialog"
      onClick={event => {
        event.currentTarget.focus({ preventScroll: true });
        show({ name, src, alt });
      }}>
      <img data-markdown-src={"/media/" + file} src={src} width={width} height={height} alt={alt} loading="lazy" />
    </button>
  </figure>;
}

export function Preview({ dialog, picture, onClose }: {
  dialog: RefObject<HTMLDialogElement | null>; picture?: Picture; onClose: () => void;
}) {
  const [actual, setActual] = useState(false);
  return <dialog ref={dialog} className="preview" aria-labelledby="preview-title"
    onClose={() => { setActual(false); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
    <div className="preview-bar">
      <strong id="preview-title">{picture?.name}</strong>
      <button type="button" className="zoom" onClick={() => setActual(!actual)}>{actual ? "Fit to window" : "Actual size"}</button>
      <button type="button" className="close icon-button" aria-label="Close screenshot"
        onClick={() => dialog.current?.close()}><Icon name="close" /></button>
    </div>
    <div className={"preview-picture" + (actual ? " actual-size" : "")} tabIndex={0}>
      {picture && <img src={picture.src} alt={picture.alt} />}
    </div>
  </dialog>;
}
