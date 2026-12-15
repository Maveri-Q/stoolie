// Some mobile networks give the phone an IPv6 address but never deliver IPv6
// traffic. Android's built-in connection code tries IPv6 first and can wait
// minutes before falling back, so every request looks stuck. Chrome races both,
// apps don't. So Stoolie tries IPv4 addresses first and gives up on any one
// address after a few seconds.
package com.maverick.stoolie.catcher

import okhttp3.Dns
import okhttp3.OkHttpClient
import java.net.Inet4Address
import java.net.InetAddress
import java.util.concurrent.TimeUnit

object Ipv4FirstDns : Dns {
  override fun lookup(hostname: String): List<InetAddress> =
    Dns.SYSTEM.lookup(hostname).sortedBy { if (it is Inet4Address) 0 else 1 }
}

const val CONNECT_TIMEOUT_S = 8L

/** For the alert code, which runs outside React. */
val alertsHttp: OkHttpClient by lazy {
  OkHttpClient.Builder()
    .dns(Ipv4FirstDns)
    .connectTimeout(CONNECT_TIMEOUT_S, TimeUnit.SECONDS)
    .readTimeout(15, TimeUnit.SECONDS)
    .callTimeout(30, TimeUnit.SECONDS)
    .build()
}
