package xyz.stepskop.love.recents

import android.os.Build
import android.view.WindowManager
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Keeps the picture of the app out of the list of open apps. Android takes it before the app could cover itself. */
class RecentsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("Recents")

    AsyncFunction("hide") { hidden: Boolean ->
      val activity = appContext.currentActivity ?: return@AsyncFunction
      if (Build.VERSION.SDK_INT >= 33) {
        activity.setRecentsScreenshotEnabled(!hidden)
      } else if (hidden) {
        // Older versions can only do it together with the person's own screenshots.
        activity.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
      } else {
        activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
      }
    }.runOnQueue(Queues.MAIN)
  }
}
