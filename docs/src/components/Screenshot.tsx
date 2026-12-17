import { Button } from "@base-ui/react/button";
import { Dialog } from "@base-ui/react/dialog";
import { Toggle } from "@base-ui/react/toggle";
import { createContext, useContext, useState } from "react";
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
    <Button aria-label={"Enlarge " + name + " screenshot"} aria-haspopup="dialog"
      onClick={event => {
        event.currentTarget.focus({ preventScroll: true });
        show({ name, src, alt });
      }}>
      <img data-markdown-src={"/media/" + file} src={src} width={width} height={height} alt={alt} loading="lazy" />
    </Button>
  </figure>;
}

export function Preview({ picture, onClose }: { picture?: Picture; onClose: () => void }) {
  const [actual, setActual] = useState(false);
  return <Dialog.Root open={!!picture} onOpenChange={open => { if (!open) onClose(); }}
    onOpenChangeComplete={open => { if (!open) setActual(false); }}>
    <Dialog.Portal>
      <Dialog.Backdrop className="dialog-backdrop" />
      <Dialog.Popup className="dialog preview">
        <div className="preview-bar">
          <Dialog.Title render={<strong />}>{picture?.name}</Dialog.Title>
          <Toggle className="zoom" aria-label="Actual size" pressed={actual} onPressedChange={setActual}>
            {actual ? "Fit to window" : "Actual size"}
          </Toggle>
          <Dialog.Close className="close icon-button" aria-label="Close screenshot"><Icon name="close" /></Dialog.Close>
        </div>
        <div className={"preview-picture" + (actual ? " actual-size" : "")} tabIndex={0}>
          {picture && <img src={picture.src} alt={picture.alt} />}
        </div>
      </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>;
}
