package com.maverick.stoolie.catcher

import android.app.Application
import android.content.Context
import com.facebook.react.modules.network.OkHttpClientFactory
import com.facebook.react.modules.network.OkHttpClientProvider
import expo.modules.core.interfaces.ApplicationLifecycleListener
import expo.modules.core.interfaces.Package
import okhttp3.OkHttpClient
import java.util.concurrent.TimeUnit

/** Sets up the app's own fetch() the same way, before React starts. */
class CatcherPackage : Package {
  override fun createApplicationLifecycleListeners(context: Context): List<ApplicationLifecycleListener> =
    listOf(
      object : ApplicationLifecycleListener {
        override fun onCreate(application: Application) {
          OkHttpClientProvider.setOkHttpClientFactory(
            object : OkHttpClientFactory {
              override fun createNewNetworkModuleClient(): OkHttpClient =
                OkHttpClientProvider.createClientBuilder(application)
                  .dns(Ipv4FirstDns)
                  .connectTimeout(CONNECT_TIMEOUT_S, TimeUnit.SECONDS)
                  .build()
            },
          )
        }
      },
    )
}
