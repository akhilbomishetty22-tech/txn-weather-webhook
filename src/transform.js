// Maps transaction + weather data to the exact notification schema.
export function buildNotification(transaction, weather) {
  return {
    event: 'transaction_weather_notification',
    transaction_id: transaction.transaction_id,
    order_id: transaction.order_id,
    status: transaction.status,
    amount_inr: transaction.amount_inr,
    location: transaction.location.city,
    weather: {
      temperature_c: weather.temperature_2m,
      humidity_percent: weather.relative_humidity_2m,
      weather_code: weather.weather_code,
      observed_at: weather.time,
    },
    completed_at: transaction.completed_at,
  };
}
