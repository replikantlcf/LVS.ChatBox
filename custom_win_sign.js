// Local build hook: code signing is not available in this environment.
// electron-builder expects a module exporting an async sign(options) function.
module.exports = async function sign(_options) {
  return Promise.resolve()
}
