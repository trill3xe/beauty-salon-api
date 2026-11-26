export function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Внутренняя ошибка сервера';
  let errors = err.errors || null;

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    message = 'Некорректный формат JSON в теле запроса';
  }

  if (err.code === 'P2002') {
    statusCode = 409;
    message = 'Запись с такими уникальными данными уже существует';
    errors = err.meta?.target ? { fields: err.meta.target } : null;
  } else if (err.code === 'P2025') {
    statusCode = 404;
    message = 'Запрашиваемая запись не найдена';
  } else if (err.code === 'P2003') {
    statusCode = 400;
    message = 'Некорректный идентификатор связанной сущности';
  }

  if (statusCode === 500) {
    console.error('Unhandled error:', err);
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(errors ? { errors } : {}),
  });
}