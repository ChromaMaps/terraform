// Bounded in-memory reuse for downloads. Evicting a promise leaves its
// current callers intact. An old failure cannot remove a newer retry.
export class RequestCache extends Map {
  constructor(limit) { super(); this.limit=limit; }
  get(key) {
    const value=super.get(key);
    if(value!==undefined) {
      super.delete(key);
      super.set(key,value);
    }
    return value;
  }
  set(key,promise) {
    super.delete(key);
    super.set(key,promise);
    if(this.size>this.limit) super.delete(this.keys().next().value);
    const drop=()=>{if(super.get(key)===promise) super.delete(key);};
    promise.then(value=>{if(value==null) drop();},drop);
    return this;
  }
}
