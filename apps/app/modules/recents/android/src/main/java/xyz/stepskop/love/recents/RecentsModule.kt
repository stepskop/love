package xyz.stepskop.love.recents

import android.R
import android.os.Build
import android.view.View
import android.view.WindowManager
import android.view.inspector.WindowInspector
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Keeps the picture of the app out of the list of open apps. Android takes it before the app could cover itself. */
class RecentsModule : Module() {
  private var coversWhenAway = false
  private var covered = listOf<View>()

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

    AsyncFunction("coverWhenAway") { on: Boolean -> coversWhenAway = on }.runOnQueue(Queues.MAIN)

    AsyncFunction("uncover") { uncover() }.runOnQueue(Queues.MAIN)

    // React Native draws nothing while the app is away. Without this, the person's numbers would be seen for a moment before the lock.
    OnActivityEntersBackground {
      if (coversWhenAway) cover()
    }
  }

  private fun cover() {
    uncover()
    // Open forms have windows of their own.
    val windows = if (Build.VERSION.SDK_INT >= 29) WindowInspector.getGlobalWindowViews() else listOfNotNull(appContext.currentActivity?.window?.decorView)
    covered = windows.map { it.findViewById<View>(R.id.content) ?: it }
    covered.forEach { it.alpha = 0f }
  }

  private fun uncover() {
    covered.forEach { it.alpha = 1f }
    covered = listOf()
  }
}
