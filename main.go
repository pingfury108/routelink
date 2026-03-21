package main

import (
	"embed"
	"fmt"
	"io/fs"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"

	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"
	"github.com/urfave/cli/v2"

	"routelink/handlers"
	"routelink/internal/database"
	"routelink/internal/repository"
	"routelink/middleware"
	"routelink/services"
)

//go:embed frontend/dist/*
var uiFS embed.FS

func main() {
	if err := godotenv.Load(); err != nil {
		slog.Debug("No .env file found, using environment variables")
	}

	app := &cli.App{
		Name:  "routelink",
		Usage: "RouteLink - 路由链接管理平台",
		Flags: []cli.Flag{
			&cli.StringFlag{
				Name:    "host",
				Usage:   "Server host",
				Value:   "0.0.0.0",
				EnvVars: []string{"HOST"},
			},
			&cli.IntFlag{
				Name:    "port",
				Usage:   "Server port",
				Value:   8080,
				EnvVars: []string{"PORT"},
			},
			&cli.StringFlag{
				Name:     "admin-key",
				Usage:    "Admin authentication key",
				EnvVars:  []string{"ADMIN_KEY"},
				Required: true,
			},
			&cli.StringFlag{
				Name:    "db",
				Usage:   "SQLite database path",
				Value:   "routelink.db",
				EnvVars: []string{"DB_PATH"},
			},
			&cli.BoolFlag{
				Name:    "debug",
				Usage:   "Enable debug mode",
				Value:   false,
				EnvVars: []string{"DEBUG"},
			},
			&cli.StringFlag{
				Name:    "log-level",
				Usage:   "Log level (debug, info, warn, error)",
				Value:   "info",
				EnvVars: []string{"LOG_LEVEL"},
			},
		},
		Action: runServer,
	}

	if err := app.Run(os.Args); err != nil {
		slog.Error("Failed to start server", "error", err)
		os.Exit(1)
	}
}

func runServer(c *cli.Context) error {
	// 配置日志
	logLevel := c.String("log-level")
	level := slog.LevelInfo
	switch logLevel {
	case "debug":
		level = slog.LevelDebug
	case "warn":
		level = slog.LevelWarn
	case "error":
		level = slog.LevelError
	}
	opts := &slog.HandlerOptions{Level: level}
	logger := slog.New(slog.NewTextHandler(os.Stdout, opts))
	slog.SetDefault(logger)

	// 配置 Gin
	debug := c.Bool("debug")
	if !debug {
		gin.SetMode(gin.ReleaseMode)
		gin.DefaultWriter = os.Stdout
		gin.DisableConsoleColor()
	}

	// 初始化数据库
	dbPath := c.String("db")
	if err := database.Init(dbPath, debug); err != nil {
		slog.Error("Failed to initialize database", "error", err)
		return err
	}
	defer database.Close()

	// 同步数据库表结构
	if err := database.SyncModels(
		new(repository.Hotel),
		new(repository.RoomType),
		new(repository.Route),
		new(repository.Waypoint),
		new(repository.Coordinator),
		new(repository.TourGroup),
		new(repository.RoomRequirement),
		new(repository.RoomBooking),
	); err != nil {
		slog.Error("Failed to sync database models", "error", err)
		return err
	}
	// 依赖注入
	adminKey := c.String("admin-key")
	authService := services.NewAuthService(adminKey)
	hotelService := services.NewHotelService()
	routeService := services.NewRouteService()
	coordinatorService := services.NewCoordinatorService()
	tourGroupService := services.NewTourGroupService()
	roomService := services.NewRoomService()
	statsService := services.NewStatsService()
	aiFormAssistService := services.NewAIFormAssistServiceFromEnv()
	aiCfg := aiFormAssistService.Config()
	slog.Info("AI form assist config",
		"base_url", aiCfg.BaseURL,
		"model", aiCfg.Model,
		"has_key", aiCfg.HasKey,
	)

	authHandler := handlers.NewAuthHandler(authService)
	hotelHandler := handlers.NewHotelHandler(hotelService)
	routeHandler := handlers.NewRouteHandler(routeService)
	coordinatorHandler := handlers.NewCoordinatorHandler(coordinatorService)
	tourGroupHandler := handlers.NewTourGroupHandler(tourGroupService)
	roomHandler := handlers.NewRoomHandler(roomService)
	statsHandler := handlers.NewStatsHandler(statsService)
	aiFormAssistHandler := handlers.NewAIFormAssistHandler(aiFormAssistService)

	// 设置路由
	r := gin.New()
	r.Use(gin.Recovery())
	r.Use(middleware.CORS())
	r.Use(middleware.Logging())

	api := r.Group("/api")
	{
		api.POST("/auth/validate", authHandler.Validate)

		// 酒店路由
		hotels := api.Group("/hotels")
		hotels.Use(middleware.AuthMiddleware(authService))
		{
			hotels.GET("", hotelHandler.ListHotels)
			hotels.POST("", hotelHandler.CreateHotel)
			hotels.GET("/:id", hotelHandler.GetHotel)
			hotels.PUT("/:id", hotelHandler.UpdateHotel)
			hotels.DELETE("/:id", hotelHandler.DeleteHotel)
			hotels.GET("/:id/room-types", hotelHandler.ListRoomTypes)
			hotels.POST("/:id/room-types", hotelHandler.CreateRoomType)
			hotels.PUT("/room-types/:roomTypeId", hotelHandler.UpdateRoomType)
			hotels.DELETE("/room-types/:roomTypeId", hotelHandler.DeleteRoomType)
		}

		// 路线路由
		routes := api.Group("/routes")
		routes.Use(middleware.AuthMiddleware(authService))
		{
			routes.GET("", routeHandler.ListRoutes)
			routes.POST("", routeHandler.CreateRoute)
			routes.GET("/:id", routeHandler.GetRoute)
			routes.PUT("/:id", routeHandler.UpdateRoute)
			routes.DELETE("/:id", routeHandler.DeleteRoute)
			routes.PUT("/:id/waypoints", routeHandler.UpdateWaypoints)
		}

		// 计调路由
		coordinators := api.Group("/coordinators")
		coordinators.Use(middleware.AuthMiddleware(authService))
		{
			coordinators.GET("", coordinatorHandler.ListCoordinators)
			coordinators.POST("", coordinatorHandler.CreateCoordinator)
			coordinators.PUT("/:id", coordinatorHandler.UpdateCoordinator)
			coordinators.DELETE("/:id", coordinatorHandler.DeleteCoordinator)
		}

		// 旅行团路由
		groups := api.Group("/tour-groups")
		groups.Use(middleware.AuthMiddleware(authService))
		{
			groups.GET("", tourGroupHandler.ListTourGroups)
			groups.POST("", tourGroupHandler.CreateTourGroup)
			groups.GET("/:id", tourGroupHandler.GetTourGroup)
			groups.PUT("/:id", tourGroupHandler.UpdateTourGroup)
			groups.DELETE("/:id", tourGroupHandler.DeleteTourGroup)
			groups.GET("/:id/room-requirements", tourGroupHandler.GetRoomRequirements)
			groups.PUT("/room-requirements/:reqId", tourGroupHandler.UpdateRoomRequirement)
			groups.PUT("/:id/reschedule", tourGroupHandler.RescheduleTourGroup)
		}

		// 房间调度路由
		rooms := api.Group("/rooms")
		rooms.Use(middleware.AuthMiddleware(authService))
		{
			rooms.GET("/daily-needs", roomHandler.GetDailyNeeds)
			rooms.GET("/daily-group-status", roomHandler.GetDailyGroupStatus)
			rooms.GET("/calendar", roomHandler.GetCalendarView)
			rooms.GET("/calendar-groups", roomHandler.GetCalendarGroups)
			rooms.GET("/available-hotels", roomHandler.GetAvailableHotels)
			rooms.GET("/bookings", roomHandler.ListBookings)
			rooms.GET("/bookings-by-date", roomHandler.ListBookingsByDateRange)
			rooms.POST("/bookings", roomHandler.CreateBooking)
			rooms.GET("/bookings/:id", roomHandler.GetBooking)
			rooms.PUT("/bookings/:id", roomHandler.UpdateBooking)
			rooms.DELETE("/bookings/:id", roomHandler.CancelBooking)
		}

		// AI 表单辅助
		ai := api.Group("/ai")
		ai.Use(middleware.AuthMiddleware(authService))
		{
			ai.POST("/form-assist/parse", aiFormAssistHandler.Parse)
		}

		// 统计分析
		stats := api.Group("/stats")
		stats.Use(middleware.AuthMiddleware(authService))
		{
			stats.GET("/bookings", statsHandler.GetBookingStats)
		}
	}

	// 静态文件服务
	uiDistFS, err := fs.Sub(uiFS, "frontend/dist")
	if err != nil {
		return err
	}
	fileServer := http.FileServer(http.FS(uiDistFS))
	serveIndex := func(c *gin.Context) {
		c.Header("Content-Type", "text/html; charset=utf-8")
		data, err := uiFS.ReadFile("frontend/dist/index.html")
		if err != nil {
			c.String(http.StatusInternalServerError, "Error loading index.html")
			return
		}
		c.Data(http.StatusOK, "text/html; charset=utf-8", data)
	}
	r.GET("/", serveIndex)
	r.NoRoute(func(c *gin.Context) {
		path := c.Request.URL.Path
		if strings.HasPrefix(path, "/api/") {
			c.JSON(http.StatusNotFound, gin.H{"error": "not found"})
			return
		}

		if c.Request.Method != http.MethodGet && c.Request.Method != http.MethodHead {
			c.Status(http.StatusNotFound)
			return
		}

		cleanPath := strings.TrimPrefix(path, "/")
		if cleanPath != "" {
			if f, err := uiDistFS.Open(cleanPath); err == nil {
				_ = f.Close()
				fileServer.ServeHTTP(c.Writer, c.Request)
				return
			}
		}

		serveIndex(c)
	})

	// 启动服务
	host := c.String("host")
	port := c.Int("port")
	addr := fmt.Sprintf("%s:%d", host, port)
	slog.Info("Starting server", "addr", addr, "debug", debug, "db", dbPath)

	go func() {
		if err := r.Run(addr); err != nil {
			slog.Error("Server error", "error", err)
		}
	}()

	// 优雅关闭
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	slog.Info("Shutting down server")
	return nil
}
