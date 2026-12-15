// Makes the Android build use CMake 3.31.6. Its ninja handles Windows paths over
// 260 characters; the default CMake 3.22.1 fails on this project's long C++ paths.
// Kept as a plugin so `expo prebuild` doesn't wipe the setting.
const { withAppBuildGradle } = require('expo/config-plugins')

module.exports = function withCmakeVersion(config) {
  return withAppBuildGradle(config, (c) => {
    const line = 'externalNativeBuild { cmake { version "3.31.6" } }'
    if (!c.modResults.contents.includes(line)) {
      c.modResults.contents = c.modResults.contents.replace(/^android \{/m, `android {\n    ${line}`)
    }
    return c
  })
}
