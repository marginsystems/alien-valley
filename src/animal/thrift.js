// On a phone nothing stays in memory twice: once the graphics card has an array, the page lets go of its own.
// Switched on by the page before anything is built (quality 0). Then an attribute or a picture must not change any more.
export const thrift = {on: false}
export const once = attribute => thrift.on ? attribute.onUpload(function () { this.array = null }) : attribute
export const sent = picture => { if (thrift.on) picture.onUpdate = () => { picture.image.data = null; picture.onUpdate = null }; return picture }
