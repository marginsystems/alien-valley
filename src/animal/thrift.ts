import type { BufferAttribute, Texture, WebGLRenderer } from 'three';

type Picture = Texture<{ data: unknown }>;

export const thrift: { on: boolean; renderer: WebGLRenderer | null } = { on: false, renderer: null };
export const once = <A extends BufferAttribute>(attribute: A): A =>
  thrift.on
    ? attribute.onUpload(function (this: { array: unknown }) {
        this.array = null;
      })
    : attribute;
export const sent = <P extends Picture>(picture: P): P => {
  if (thrift.on)
    picture.onUpdate = () => {
      picture.image.data = null;
      picture.onUpdate = null;
    };
  return picture;
};
export const gone = <P extends Picture>(picture: P): P => {
  sent(picture);
  if (thrift.on) thrift.renderer?.initTexture(picture);
  return picture;
};
